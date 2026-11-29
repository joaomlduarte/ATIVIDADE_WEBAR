// Ponto de entrada: monta a cena Three.js, carrega o conteúdo e liga os dois
// modos de uso. No modo RA o conteúdo fica preso ao marcador visto pela câmera;
// no modo 3D ele fica sobre uma bancada virtual, para testar sem câmera.
//
// Parâmetros de URL úteis:
//   ?modo=ra | ?modo=3d   abre direto em um modo
//   &passo=3              abre em um passo específico
//   &marcador=parede      modo RA com o marcador em pé (parede ou outra tela)
//   &fonte=imagem         modo RA com uma foto de teste no lugar da câmera

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { roteiro } from './roteiro.js';
import { ConteudoRA } from './conteudo.js';
import { Hud } from './hud.js';
import { iniciarRastreamento } from './ar-marcador.js';

const parametros = new URLSearchParams(location.search);
const tela = document.getElementById('tela');

// ------------------------------------------------------------ cena
const renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0); // fundo transparente: a câmera aparece por trás
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const cena = new THREE.Scene();
// O ambiente dá os reflexos das peças metálicas; as luzes dão o volume
cena.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
cena.environmentIntensity = 0.55;
cena.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.3));
const luz = new THREE.DirectionalLight(0xffffff, 1.5);
luz.position.set(1.5, 3, 2);
cena.add(luz);

// "ancora" é onde o conteúdo fica. No modo RA ela segue o marcador com suavização.
const ancora = new THREE.Group();
ancora.visible = false;
cena.add(ancora);
const raizMarcador = new THREE.Group(); // posicionada pelo AR.js a cada quadro
cena.add(raizMarcador);

// "apoio" vira o conteúdo conforme a posição do marcador: deitado na mesa ou em pé
// (em uma parede ou em outra tela), caso em que o modelo fica de lado para quem olha.
const apoio = new THREE.Group();
ancora.add(apoio);
const conteudo = new ConteudoRA(roteiro);
apoio.add(conteudo.raiz);

// ------------------------------------------------------------ estado
let modo = null; // 'ra' | '3d'
let camera = null;
let controles = null;
let rastreio = null;
let ultimoVisto = -Infinity;
let autoAtivo = (roteiro.automatico?.ativo ?? true) && parametros.get('auto') !== '0'; // &auto=0 abre pausado
let tempoNoPasso = 0; // segundos do passo atual já contados pelo avanço automático
let cameraMexida = false; // modo 3D: a pessoa já girou ou aproximou a câmera
let primeiraPessoa = parametros.get('vista') === '1p'; // modo 3D: vista de quem empunha a arma
let raEmPaisagem = false; // modo RA: posição do aparelho quando a câmera foi aberta
let marcadorNaParede = parametros.get('marcador') === 'parede';
let indicePasso = THREE.MathUtils.clamp((parseInt(parametros.get('passo'), 10) || 1) - 1, 0, roteiro.passos.length - 1);

const hud = new Hud(roteiro, {
  iniciarRA,
  iniciar3D,
  anterior: () => irPara(indicePasso - 1),
  proximo: () => irPara(indicePasso === roteiro.passos.length - 1 ? 0 : indicePasso + 1),
  repetir: () => conteudo.repetir(),
  irPara,
  alternarModo,
  alternarVista: () => {
    primeiraPessoa = !primeiraPessoa;
    aplicarVista();
  },
  alternarAuto: () => {
    autoAtivo = !autoAtivo;
    hud.auto(autoAtivo, segundosDoPasso());
  },
  alternarApoio: () => {
    marcadorNaParede = !marcadorNaParede;
    apoiarConteudo();
  },
});

// Com o marcador em pé, o modelo gira 90° e fica centralizado sobre ele, um pouco à frente
function apoiarConteudo() {
  const naParede = modo === 'ra' && marcadorNaParede;
  const alturaDoCentro = roteiro.modelo.enquadramento?.alvo?.[1] ?? 0.4;
  apoio.rotation.x = naParede ? -Math.PI / 2 : 0;
  apoio.position.set(0, naParede ? 0.15 : 0, naParede ? alturaDoCentro : 0);
  hud.apoio(marcadorNaParede);
}

function irPara(indice) {
  if (indice < 0 || indice >= roteiro.passos.length) return;
  indicePasso = indice;
  tempoNoPasso = 0;
  hud.mostrarPasso(indice, conteudo.irParaPasso(indice));
  if (conteudo.jogo) conteudo.anunciarInterativo(); // a dica do passo interativo substitui a descrição
  hud.auto(autoAtivo, segundosDoPasso());
  hud.progressoDoAuto(0);
}

// Avanço automático: cada passo fica na tela pelo tempo do roteiro e passa sozinho
// ao seguinte (do último volta ao primeiro). No modo RA o tempo só corre com o
// marcador à vista, para nenhum passo passar sem ser visto.
// null = passo interativo, em que o avanço automático não conta tempo
function segundosDoPasso() {
  const passo = roteiro.passos[indicePasso];
  if (passo.interativo) return null;
  return passo.duracao ?? roteiro.automatico?.segundosPorPasso ?? 10;
}

function avancarSozinho(dt) {
  if (!autoAtivo || !modo || (modo === 'ra' && !ancora.visible) || segundosDoPasso() === null) return;
  tempoNoPasso += dt;
  hud.progressoDoAuto(tempoNoPasso / segundosDoPasso());
  if (tempoNoPasso >= segundosDoPasso()) irPara((indicePasso + 1) % roteiro.passos.length);
}

// ------------------------------------------------------------ cliques nas peças
// No passo interativo, um clique (ou toque) sem arrastar aciona a peça apontada.
conteudo.aoMudarInterativo = (info) => hud.interativo(info);

const raio = new THREE.Raycaster();
function pecaSobOPonteiro(evento) {
  if (!camera || !conteudo.jogo || !ancora.visible) return null;
  const area = tela.getBoundingClientRect();
  const x = ((evento.clientX - area.left) / area.width) * 2 - 1;
  const y = -((evento.clientY - area.top) / area.height) * 2 + 1;
  // Raio montado à mão: serve também para a câmera do modo RA, cuja projeção vem do AR.js
  camera.updateMatrixWorld();
  raio.ray.origin.setFromMatrixPosition(camera.matrixWorld);
  raio.ray.direction.set(x, y, 0.5).unproject(camera).sub(raio.ray.origin).normalize();
  return conteudo.pecaClicavel(raio.intersectObject(conteudo.modelo, true));
}

let toque = null;
tela.addEventListener('pointerdown', (evento) => (toque = { x: evento.clientX, y: evento.clientY }));
tela.addEventListener('pointerup', (evento) => {
  const parado = toque && Math.hypot(evento.clientX - toque.x, evento.clientY - toque.y) < 8;
  toque = null;
  if (!parado) return; // foi um arrasto para girar a câmera
  const peca = pecaSobOPonteiro(evento);
  if (peca) conteudo.clicar(peca);
});
tela.addEventListener('pointermove', (evento) => {
  if (evento.pointerType !== 'mouse' || evento.buttons) return;
  tela.style.cursor = pecaSobOPonteiro(evento) ? 'pointer' : '';
});

// Acesso pelo console do navegador, útil para depurar: guiaRA.irPara(6), guiaRA.conteudo...
window.guiaRA = {
  roteiro,
  conteudo,
  irPara,
  get camera() {
    return camera;
  },
};

// Trocar de modo recarrega a página: é a forma mais simples de liberar a câmera
function alternarModo() {
  recarregarEm(modo === 'ra' ? '3d' : 'ra');
}

// Recarrega a página em um modo, mantendo o passo atual e as opções da URL
function recarregarEm(modoDestino) {
  const destino = new URLSearchParams({ modo: modoDestino, passo: indicePasso + 1 });
  if (marcadorNaParede) destino.set('marcador', 'parede');
  if (parametros.get('fonte') === 'imagem') destino.set('fonte', 'imagem');
  if (!autoAtivo) destino.set('auto', '0');
  if (primeiraPessoa) destino.set('vista', '1p');
  location.search = destino.toString();
}

// ------------------------------------------------------------ carga do modelo
const carga = conteudo
  .carregar((fracao) => hud.progressoDaCarga(fracao))
  .then(() => {
    irPara(indicePasso);
    hud.modeloPronto();
  });

carga.then(
  () => {
    if (parametros.get('modo') === 'ra') iniciarRA();
    else if (parametros.get('modo') === '3d') iniciar3D();
  },
  (erro) => {
    console.error(erro);
    hud.erroDeInicio('Não foi possível carregar o modelo 3D. Verifique a conexão e recarregue a página.');
  },
);

// ------------------------------------------------------------ modo 3D (sem câmera)
function iniciar3D() {
  if (modo) return;
  modo = '3d';

  camera = new THREE.PerspectiveCamera(42, 1, 0.05, 50); // a proporção certa vem em redimensionar()
  controles = new OrbitControls(camera, tela);
  controles.addEventListener('start', () => (cameraMexida = true));
  controles.target.set(...(roteiro.modelo.enquadramento?.alvo ?? [0, 0.4, 0]));
  controles.enableDamping = true;
  controles.minDistance = 0.8;
  controles.maxDistance = 9;
  controles.maxPolarAngle = Math.PI * 0.49; // não deixa a câmera passar para baixo da bancada

  cena.add(criarBancada());
  ancora.visible = true;
  redimensionar();
  hud.entrarNoModo('3d');
  aplicarVista();
}

// Alterna a câmera do modo 3D entre a vista livre (conjunto enquadrado) e a
// primeira pessoa. Nas duas a pessoa ainda pode girar e aproximar com o dedo.
function aplicarVista() {
  if (modo !== '3d') return;
  const vista = primeiraPessoa ? roteiro.modelo.primeiraPessoa : null;
  camera.fov = vista?.campo ?? 42;
  camera.updateProjectionMatrix();
  if (vista) {
    controles.target.set(...vista.alvo);
    camera.position.set(...vista.camera);
    cameraMexida = true; // não reenquadrar ao redimensionar
  } else {
    controles.target.set(...(roteiro.modelo.enquadramento?.alvo ?? [0, 0.4, 0]));
    cameraMexida = false;
    enquadrar();
  }
  hud.vista(primeiraPessoa);
}

// Afasta a câmera o suficiente para o conjunto caber na tela, em pé ou deitada.
// A altura pedida no roteiro é maior que a do modelo porque os alertas e o
// painel de passos cobrem o alto e o pé da tela.
function enquadrar() {
  const { largura = 2.1, altura = 2 } = roteiro.modelo.enquadramento ?? {};
  // Uma janela ainda sem tamanho daria uma proporção inválida e a câmera iria para NaN
  const proporcao = Number.isFinite(camera.aspect) && camera.aspect > 0 ? camera.aspect : 1;
  const metadeVertical = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const metadeHorizontal = metadeVertical * proporcao;
  const distancia = Math.max(largura / 2 / metadeHorizontal, altura / 2 / metadeVertical);
  const direcao = new THREE.Vector3(0.55, 0.4, 0.74).normalize();
  camera.position.copy(controles.target).addScaledVector(direcao, distancia);
}

// Bancada virtual com o desenho de um marcador, só para dar referência no modo 3D
function criarBancada() {
  const bancada = new THREE.Group();

  const piso = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 64),
    new THREE.MeshStandardMaterial({ color: 0x1b222b, roughness: 0.95, metalness: 0 }),
  );
  piso.rotation.x = -Math.PI / 2;
  piso.position.y = -0.004;

  const grade = new THREE.GridHelper(4, 16, 0x465365, 0x2b3440);
  grade.position.y = -0.002;

  const desenho = document.createElement('canvas');
  desenho.width = desenho.height = 256;
  const ctx = desenho.getContext('2d');
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#111';
  ctx.fillRect(24, 24, 208, 208);
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(76, 76, 104, 104);
  ctx.fillStyle = '#111';
  ctx.font = '700 22px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('marcador', 128, 128);
  const textura = new THREE.CanvasTexture(desenho);
  textura.colorSpace = THREE.SRGBColorSpace;
  const marcador = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({ map: textura, roughness: 0.9, metalness: 0 }),
  );
  marcador.rotation.x = -Math.PI / 2;

  bancada.add(piso, grade, marcador);
  return bancada;
}

// ------------------------------------------------------------ modo RA (com câmera)
const MENSAGENS_DE_ERRO = {
  'sem-https':
    'A câmera só funciona em endereço seguro (https) ou em localhost. Abra a versão publicada do site ou use o modo 3D.',
  'sem-suporte': 'Este navegador não dá acesso à câmera. Tente o Chrome ou o Safari atualizados, ou use o modo 3D.',
  'permissao-negada':
    'O acesso à câmera foi negado. Libere a câmera nas permissões do site e tente de novo, ou use o modo 3D.',
  'sem-camera': 'Nenhuma câmera foi encontrada neste aparelho. Use o modo 3D.',
  'camera-ocupada': 'A câmera está em uso por outro aplicativo. Feche-o e tente de novo.',
  camera: 'Não foi possível abrir a câmera. Tente de novo ou use o modo 3D.',
  rede: 'Não foi possível baixar a biblioteca de realidade aumentada. Verifique a conexão e tente de novo.',
};

async function iniciarRA() {
  if (modo) return;
  hud.liberarInicio(false);
  hud.avisoDeInicio('Abrindo a câmera…');

  const cameraRA = new THREE.Camera(); // a projeção vem da calibração do AR.js
  raEmPaisagem = window.innerWidth > window.innerHeight;
  try {
    rastreio = await iniciarRastreamento({
      renderer,
      camera: cameraRA,
      raizMarcador,
      fonte: parametros.get('fonte') === 'imagem' ? 'imagem' : 'camera',
    });
  } catch (erro) {
    console.error(erro);
    hud.erroDeInicio(MENSAGENS_DE_ERRO[erro.codigo] ?? MENSAGENS_DE_ERRO.camera);
    hud.liberarInicio(true);
    return;
  }

  modo = 'ra';
  camera = cameraRA;
  cena.add(camera);
  hud.entrarNoModo('ra');
  apoiarConteudo();
  setTimeout(redimensionar, 500); // o vídeo pode mudar de tamanho logo depois de abrir
}

// Faz a âncora seguir o marcador sem tremer e sem sumir a cada falha de detecção
function seguirMarcador(dt) {
  const agora = performance.now();
  if (rastreio.atualizar()) {
    if (!ancora.visible) {
      ancora.position.copy(raizMarcador.position);
      ancora.quaternion.copy(raizMarcador.quaternion);
      ancora.scale.copy(raizMarcador.scale);
    } else {
      const mistura = 1 - Math.exp(-dt * 18);
      ancora.position.lerp(raizMarcador.position, mistura);
      ancora.quaternion.slerp(raizMarcador.quaternion, mistura);
      ancora.scale.lerp(raizMarcador.scale, mistura);
    }
    ancora.visible = true;
    ultimoVisto = agora;
  } else if (agora - ultimoVisto > 600) {
    ancora.visible = false;
  }
  hud.status(ancora.visible ? null : 'Aponte a câmera para o marcador');
}

// ------------------------------------------------------------ laço de desenho
function redimensionar() {
  if (modo === 'ra') {
    rastreio.redimensionar();
  } else if (modo === '3d') {
    // A página pode abrir com a janela ainda sem tamanho (aba em segundo plano):
    // espera o próximo "resize" em vez de calcular com zero
    if (!window.innerWidth || !window.innerHeight) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    // Enquanto a pessoa não mexer na câmera, o conjunto é reenquadrado na nova proporção
    if (!cameraMexida) enquadrar();
  }
}
window.addEventListener('resize', redimensionar);
window.addEventListener('orientationchange', () =>
  setTimeout(() => {
    // A resolução da câmera e a orientação do detector são definidas ao abrir a RA.
    // Se o aparelho foi virado entre em pé e deitado, a RA é reaberta já na nova posição.
    if (modo === 'ra' && raEmPaisagem !== window.innerWidth > window.innerHeight) recarregarEm('ra');
    else redimensionar();
  }, 300),
);

const relogio = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(relogio.getDelta(), 0.1);
  if (!camera) return;
  if (modo === 'ra') seguirMarcador(dt);
  controles?.update();
  avancarSozinho(dt);
  conteudo.atualizar(dt);
  renderer.render(cena, camera);
});
