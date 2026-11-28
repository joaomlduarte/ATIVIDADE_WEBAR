// Alertas visuais e rótulos em 3D: ícones que ficam sempre de frente para a
// câmera, presos a um ponto do modelo, desenhados em um <canvas>.

import * as THREE from 'three';

const TAMANHO = 128;
const texturas = new Map();

function novaTela() {
  const tela = document.createElement('canvas');
  tela.width = tela.height = TAMANHO;
  return tela;
}

function comoTextura(tela) {
  const textura = new THREE.CanvasTexture(tela);
  textura.colorSpace = THREE.SRGBColorSpace;
  return textura;
}

function triangulo(ctx, fundo, borda) {
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 16);
  ctx.lineTo(114, 106);
  ctx.lineTo(14, 106);
  ctx.closePath();
  ctx.lineWidth = 18;
  ctx.strokeStyle = borda;
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.strokeStyle = fundo;
  ctx.stroke();
  ctx.fillStyle = fundo;
  ctx.fill();
}

function circulo(ctx, fundo, borda) {
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.fillStyle = fundo;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = borda;
  ctx.stroke();
}

function texto(ctx, conteudo, cor, tamanho, y) {
  ctx.fillStyle = cor;
  ctx.font = `800 ${tamanho}px system-ui, "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(conteudo, 64, y);
}

const DESENHOS = {
  perigo(ctx) {
    triangulo(ctx, '#e5352b', '#ffffff');
    texto(ctx, '!', '#ffffff', 64, 72);
  },
  atencao(ctx) {
    triangulo(ctx, '#ffb300', '#1d1600');
    texto(ctx, '!', '#1d1600', 64, 72);
  },
  info(ctx) {
    circulo(ctx, '#1e63c9', '#ffffff');
    texto(ctx, 'i', '#ffffff', 72, 66);
  },
  ok(ctx) {
    circulo(ctx, '#1b8f4d', '#ffffff');
    ctx.beginPath();
    ctx.moveTo(40, 66);
    ctx.lineTo(58, 84);
    ctx.lineTo(90, 46);
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  },
};

function texturaDoNivel(nivel) {
  if (!texturas.has(nivel)) {
    const tela = novaTela();
    (DESENHOS[nivel] ?? DESENHOS.atencao)(tela.getContext('2d'));
    texturas.set(nivel, comoTextura(tela));
  }
  return texturas.get(nivel);
}

function texturaDoRotulo(conteudo) {
  const chave = `rotulo:${conteudo}`;
  if (!texturas.has(chave)) {
    const tela = novaTela();
    const ctx = tela.getContext('2d');
    circulo(ctx, '#10151c', '#ffb300');
    texto(ctx, conteudo, '#ffffff', conteudo.length > 1 ? 52 : 66, 68);
    texturas.set(chave, comoTextura(tela));
  }
  return texturas.get(chave);
}

function criarIcone(textura, posicao) {
  const material = new THREE.SpriteMaterial({ map: textura, depthTest: false, transparent: true, toneMapped: false });
  const icone = new THREE.Sprite(material);
  icone.position.set(...posicao);
  icone.renderOrder = 10; // desenhado por cima do modelo, para nunca ficar escondido
  return icone;
}

// Ícone de alerta que pulsa sobre o ponto de risco
export function criarIconeAlerta({ nivel = 'atencao', posicao, tamanho = 0.17 }) {
  const icone = criarIcone(texturaDoNivel(nivel), posicao);
  const ritmo = nivel === 'perigo' ? 7 : 4;
  icone.userData.atualizar = (tempo) => {
    const escala = tamanho * (1 + 0.14 * Math.sin(tempo * ritmo));
    icone.scale.set(escala, escala, 1);
  };
  icone.userData.atualizar(0);
  return icone;
}

// Rótulo redondo com um número ou texto curto (por exemplo, uma ordem de aperto)
export function criarRotulo({ texto: conteudo, posicao, tamanho = 0.085 }) {
  const icone = criarIcone(texturaDoRotulo(String(conteudo)), posicao);
  icone.scale.set(tamanho, tamanho, 1);
  return icone;
}

// ------------------------------------------------------------ etiquetas de peças
const ALTURA_DA_ETIQUETA = 72;
const FONTE_DA_ETIQUETA = '700 38px system-ui, "Segoe UI", Arial, sans-serif';

function texturaDaEtiqueta(conteudo) {
  const chave = `etiqueta:${conteudo}`;
  if (!texturas.has(chave)) {
    const tela = document.createElement('canvas');
    let ctx = tela.getContext('2d');
    ctx.font = FONTE_DA_ETIQUETA;
    tela.width = Math.ceil(ctx.measureText(conteudo).width) + 52;
    tela.height = ALTURA_DA_ETIQUETA;

    ctx = tela.getContext('2d');
    const raio = 20, borda = 3;
    ctx.beginPath();
    ctx.moveTo(borda + raio, borda);
    ctx.arcTo(tela.width - borda, borda, tela.width - borda, tela.height - borda, raio);
    ctx.arcTo(tela.width - borda, tela.height - borda, borda, tela.height - borda, raio);
    ctx.arcTo(borda, tela.height - borda, borda, borda, raio);
    ctx.arcTo(borda, borda, tela.width - borda, borda, raio);
    ctx.closePath();
    ctx.fillStyle = 'rgba(13, 17, 23, 0.92)';
    ctx.fill();
    ctx.lineWidth = borda * 2;
    ctx.strokeStyle = '#ffb300';
    ctx.stroke();

    ctx.font = FONTE_DA_ETIQUETA;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(conteudo, tela.width / 2, tela.height / 2 + 2);
    texturas.set(chave, comoTextura(tela));
  }
  return texturas.get(chave);
}

// Etiqueta com o nome de uma peça. Com "alvo", uma linha liga a etiqueta à peça.
export function criarEtiqueta({ texto: conteudo, posicao, alvo, altura = 0.062 }) {
  const textura = texturaDaEtiqueta(String(conteudo));
  const etiqueta = criarIcone(textura, posicao);
  etiqueta.scale.set((altura * textura.image.width) / textura.image.height, altura, 1);
  etiqueta.renderOrder = 11;
  if (!alvo) return etiqueta;

  const sempreVisivel = { color: 0xffb300, depthTest: false, transparent: true, toneMapped: false };
  const linha = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...posicao), new THREE.Vector3(...alvo)]),
    new THREE.LineBasicMaterial(sempreVisivel),
  );
  linha.renderOrder = 9;
  const ponta = new THREE.Mesh(new THREE.SphereGeometry(altura * 0.16, 12, 8), new THREE.MeshBasicMaterial(sempreVisivel));
  ponta.position.set(...alvo);
  ponta.renderOrder = 9;

  const grupo = new THREE.Group();
  grupo.add(linha, ponta, etiqueta);
  return grupo;
}
