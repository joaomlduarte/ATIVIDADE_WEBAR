// Conteúdo de RA: carrega o modelo .glb e controla, passo a passo, a animação
// de montagem, as peças em destaque, as setas, os alertas e os rótulos.
// Tudo fica dentro de "raiz", que o app prende ao marcador (ou à bancada 3D).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { criarSetaReta, criarSetaCurva } from './setas.js';
import { criarIconeAlerta, criarRotulo, criarEtiqueta } from './alertas.js';

const COR_DESTAQUE = new THREE.Color(0xffb300);
const OPACIDADE_EM_CORTE = 0.34;
const PAUSA_INICIAL = 0.7; // segundos com a peça parada antes do movimento
const PAUSA_FINAL = 1.6; // segundos com a peça montada antes de repetir

export class ConteudoRA {
  constructor(roteiro) {
    this.roteiro = roteiro;
    this.raiz = new THREE.Group();
    this.raiz.name = 'ConteudoRA';
    this.indicadores = new THREE.Group(); // setas, alertas e rótulos do passo atual
    this.raiz.add(this.indicadores);

    this.indice = -1;
    this.tempoNoPasso = 0;
    this.relogio = 0;
    this.destacadas = [];
    this.emCorte = [];
  }

  get totalPassos() {
    return this.roteiro.passos.length;
  }

  async carregar(aoProgredir) {
    const { arquivo, clipe, escala = 1, posicao = [0, 0, 0], rotacaoY = 0, naoDestacar = [] } = this.roteiro.modelo;

    const gltf = await new GLTFLoader().loadAsync(arquivo, (evento) => {
      if (evento.total) aoProgredir?.(evento.loaded / evento.total);
    });

    this.modelo = gltf.scene;
    this.raiz.add(this.modelo, criarSombra(this.modelo));
    this.raiz.scale.setScalar(escala);
    this.raiz.position.set(...posicao);
    this.raiz.rotation.y = THREE.MathUtils.degToRad(rotacaoY);

    // Cada malha ganha um material próprio, para destacar uma peça sem acender as outras
    this.modelo.traverse((objeto) => {
      if (!objeto.isMesh) return;
      objeto.userData.destacavel = !naoDestacar.includes(objeto.material.name);
      objeto.material = objeto.material.clone();
      objeto.userData.emissivoOriginal = objeto.material.emissive.clone();
      objeto.userData.intensidadeOriginal = objeto.material.emissiveIntensity;
    });

    // A animação nunca toca sozinha: a cada quadro o app escolhe o instante do clipe
    const animacao = gltf.animations.find((a) => a.name === clipe) ?? gltf.animations[0];
    if (animacao) {
      this.misturador = new THREE.AnimationMixer(this.modelo);
      this.acao = this.misturador.clipAction(animacao);
      this.acao.play();
      this.duracao = animacao.duration;
    }
  }

  irParaPasso(indice) {
    this.indice = THREE.MathUtils.clamp(indice, 0, this.totalPassos - 1);
    this.tempoNoPasso = 0;
    const passo = this.roteiro.passos[this.indice];

    this._limparIndicadores();
    this._cortar(passo.corte ? this.roteiro.modelo.corte ?? [] : []);
    this._destacar(passo.destaques ?? []);
    this.jogo = null;
    if (passo.interativo) this._iniciarInterativo(passo.interativo);

    for (const seta of passo.setas ?? []) {
      this.indicadores.add(seta.tipo === 'curva' ? criarSetaCurva(seta) : criarSetaReta(seta));
    }
    for (const alerta of passo.alertas ?? []) {
      if (alerta.posicao) this.indicadores.add(criarIconeAlerta(alerta));
    }
    for (const rotulo of passo.rotulos ?? []) {
      this.indicadores.add(criarRotulo(rotulo));
    }
    for (const etiqueta of passo.etiquetas ?? []) {
      this.indicadores.add(criarEtiqueta(etiqueta));
    }

    this._aplicarInstante();
    return passo;
  }

  // Recomeça a animação do passo atual (no passo interativo, volta ao estado inicial)
  repetir() {
    this.tempoNoPasso = 0;
    const passo = this.roteiro.passos[this.indice];
    if (passo?.interativo) this._iniciarInterativo(passo.interativo);
  }

  // ---------------------------------------------------------- passo interativo
  // A pessoa clica nas peças para executar as ações. O roteiro descreve os estados
  // (pose parada do clipe, dica e peças clicáveis) e as ações (peça clicada, trechos
  // do clipe a tocar e estado seguinte). "aoMudarInterativo" avisa a interface.
  _iniciarInterativo(config) {
    this.jogo = { config, estado: config.inicio, instante: config.estados[config.inicio].instante, fila: [], t: 0, disparos: 0 };
    this._anunciarInterativo();
  }

  anunciarInterativo() {
    this._anunciarInterativo();
  }

  _anunciarInterativo(aviso = null) {
    const jogo = this.jogo;
    const estado = jogo.config.estados[jogo.estado];
    const ocupado = jogo.fila.length > 0;
    this._destacar(ocupado ? [] : estado.pecas ?? []);
    this.aoMudarInterativo?.({
      dica: estado.dica,
      aviso,
      ocupado,
      disparos: jogo.disparos,
      capacidade: jogo.config.capacidade,
    });
  }

  // Nome da peça clicável atingida por um raio (a primeira da lista de interseções
  // que pertence a uma peça usada em alguma ação), ou null.
  pecaClicavel(intersecoes) {
    if (!this.jogo) return null;
    const nomes = new Set(this.jogo.config.acoes.map((acao) => acao.peca));
    for (const { object } of intersecoes) {
      for (let no = object; no && no !== this.modelo; no = no.parent) {
        if (nomes.has(no.name)) return no.name;
      }
    }
    return null;
  }

  // Executa a ação ligada à peça clicada, se ela vale no estado atual
  clicar(peca) {
    const jogo = this.jogo;
    if (!jogo || jogo.fila.length) return;
    const acao = jogo.config.acoes.find((a) => a.de === jogo.estado && a.peca === peca);
    if (!acao) {
      this._anunciarInterativo(jogo.config.avisos?.[peca] ?? 'Essa ação não vale agora.');
      return;
    }
    let { trechos, para } = acao;
    if (acao.disparo) {
      jogo.disparos += 1;
      if (jogo.disparos >= jogo.config.capacidade && acao.ultimo) ({ trechos, para } = acao.ultimo);
    }
    if (acao.recarrega) jogo.disparos = 0;
    jogo.fila = trechos.map((trecho) => [...trecho]);
    jogo.t = 0;
    jogo.destino = para;
    this._anunciarInterativo();
  }

  _avancarInterativo(dt) {
    const jogo = this.jogo;
    if (!jogo.fila.length) return;
    jogo.t += dt * (jogo.config.velocidade ?? 1);
    while (jogo.fila.length && jogo.t >= jogo.fila[0][1] - jogo.fila[0][0]) {
      jogo.t -= jogo.fila[0][1] - jogo.fila[0][0];
      jogo.fila.shift();
    }
    if (jogo.fila.length) {
      jogo.instante = jogo.fila[0][0] + jogo.t;
    } else {
      jogo.estado = jogo.destino;
      jogo.instante = jogo.config.estados[jogo.estado].instante;
      this._anunciarInterativo();
    }
  }

  atualizar(dt) {
    if (this.indice < 0) return;
    this.relogio += dt;
    this.tempoNoPasso += dt;
    if (this.jogo) this._avancarInterativo(dt);
    this._aplicarInstante();

    const brilho = 0.3 + 0.28 * Math.sin(this.relogio * 5);
    for (const malha of this.destacadas) malha.material.emissiveIntensity = brilho;
    for (const indicador of this.indicadores.children) indicador.userData.atualizar?.(this.relogio);
  }

  // Leva o clipe de animação ao instante certo para o passo atual
  _aplicarInstante() {
    if (!this.acao) return;
    const passo = this.roteiro.passos[this.indice];
    let instante = passo.tempo ?? 0;

    if (this.jogo) {
      instante = this.jogo.instante;
    } else if (passo.animacao?.ciclo) {
      instante = this._instanteContinuo(passo.animacao);
    } else if (passo.animacao) {
      const { inicio, fim } = passo.animacao;
      const duracao = fim - inicio;
      const ciclo = PAUSA_INICIAL + duracao + PAUSA_FINAL;
      const local = (this.tempoNoPasso % ciclo) - PAUSA_INICIAL;
      instante = inicio + THREE.MathUtils.clamp(local, 0, duracao);
    }

    // Um pouco antes do fim, para o clipe não voltar ao início ao chegar no último quadro
    this.acao.time = Math.min(instante, this.duracao - 0.001);
    this.misturador.update(0);
  }

  // Animação contínua: toca os trechos de "abertura" uma vez e depois repete os de
  // "ciclo" sem parar. Os trechos pulam os tempos mortos do clipe; cada emenda
  // precisa cair em instantes em que as peças estão na mesma posição.
  //
  // Com "disparos" e "recarga", o laço passa a ser: (disparos - 1) ciclos, o
  // "ultimoDisparo" (que termina com o ferrolho preso atrás) e a recarga.
  // Um trecho é [inicio, fim] ou [inicio, fim, lentidao]: lentidao 2 toca na metade da velocidade.
  _instanteContinuo({ abertura = [], ciclo, velocidade = 1, disparos = 0, ultimoDisparo = [], recarga = [] }) {
    const tamanho = ([inicio, fim, lentidao = 1]) => (fim - inicio) * lentidao;
    const duracao = (trechos) => trechos.reduce((soma, trecho) => soma + tamanho(trecho), 0);
    const percorrer = (trechos, t) => {
      for (const trecho of trechos) {
        if (t < tamanho(trecho)) return trecho[0] + t / (trecho[2] ?? 1);
        t -= tamanho(trecho);
      }
      return trechos.at(-1)[1];
    };

    let t = (this.tempoNoPasso - PAUSA_INICIAL) * velocidade;
    if (t <= 0) return (abertura[0] ?? ciclo[0])[0];
    if (t < duracao(abertura)) return percorrer(abertura, t);
    t -= duracao(abertura);

    if (!(disparos > 0 && recarga.length)) return percorrer(ciclo, t % duracao(ciclo));
    const rajada = duracao(ciclo) * (disparos - 1);
    t %= rajada + duracao(ultimoDisparo) + duracao(recarga);
    if (t < rajada) return percorrer(ciclo, t % duracao(ciclo));
    return percorrer([...ultimoDisparo, ...recarga], t - rajada);
  }

  _destacar(nomes) {
    for (const malha of this.destacadas) {
      malha.material.emissive.copy(malha.userData.emissivoOriginal);
      malha.material.emissiveIntensity = malha.userData.intensidadeOriginal;
    }
    this.destacadas = [];

    for (const nome of nomes) {
      const peca = this.modelo.getObjectByName(nome);
      if (!peca) {
        console.warn(`Roteiro: a peça "${nome}" não existe no modelo.`);
        continue;
      }
      // A peça brilha na própria cor, puxada para o amarelo de destaque,
      // para continuar reconhecível enquanto pisca
      peca.traverse((objeto) => {
        if (!objeto.isMesh || !objeto.userData.destacavel) return;
        objeto.material.emissive.copy(objeto.material.color).lerp(COR_DESTAQUE, 0.35);
        this.destacadas.push(objeto);
      });
    }
  }

  // Vista em corte: deixa translúcidas as peças indicadas, para mostrar o que há dentro
  _cortar(nomes) {
    const definir = (malha, translucida) => {
      malha.material.transparent = translucida;
      malha.material.opacity = translucida ? OPACIDADE_EM_CORTE : 1;
      malha.material.depthWrite = !translucida;
      malha.material.needsUpdate = true;
    };
    for (const malha of this.emCorte) definir(malha, false);
    this.emCorte = [];

    for (const nome of nomes) {
      const peca = this.modelo.getObjectByName(nome);
      if (!peca) {
        console.warn(`Roteiro: a peça "${nome}" não existe no modelo.`);
        continue;
      }
      peca.traverse((objeto) => {
        if (!objeto.isMesh) return;
        definir(objeto, true);
        this.emCorte.push(objeto);
      });
    }
  }

  _limparIndicadores() {
    for (const indicador of [...this.indicadores.children]) {
      indicador.traverse((objeto) => {
        if (!objeto.isSprite) objeto.geometry?.dispose();
        objeto.material?.dispose();
      });
      this.indicadores.remove(indicador);
    }
  }
}

// Sombra suave no chão, para o modelo parecer apoiado na superfície real
function criarSombra(modelo) {
  const caixa = new THREE.Box3().setFromObject(modelo);
  const tamanho = caixa.getSize(new THREE.Vector3());
  const centro = caixa.getCenter(new THREE.Vector3());

  const tela = document.createElement('canvas');
  tela.width = tela.height = 128;
  const ctx = tela.getContext('2d');
  const degrade = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  degrade.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  degrade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 128, 128);

  const sombra = new THREE.Mesh(
    new THREE.PlaneGeometry(tamanho.x * 1.35, Math.max(tamanho.z * 1.6, tamanho.x * 0.5)),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tela), transparent: true, depthWrite: false, toneMapped: false }),
  );
  sombra.name = 'Sombra';
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.set(centro.x, 0.004, centro.z);
  sombra.renderOrder = -1;
  return sombra;
}
