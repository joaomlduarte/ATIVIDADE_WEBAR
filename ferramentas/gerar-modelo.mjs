// Gera o modelo 3D da atividade: um fuzil AR-15 ESQUEMÁTICO, para fins didáticos,
// com a animação de montagem dos conjuntos principais e do ciclo de funcionamento.
//
// Uso:   node ferramentas/gerar-modelo.mjs
// Saída: assets/modelos/ar15.glb
//
// O modelo é desenhado com formas simples (cilindros, caixas e perfis extrudados)
// e proporções aproximadas: serve para visualizar o mecanismo, não é um desenho
// técnico. O arquivo é escrito "na mão" em glTF 2.0 binário (.glb), sem
// dependências: geometria indexada, sem texturas.
//
// Coordenadas do fuzil, em milímetros: eixo X ao longo do cano (boca em +X),
// Y para cima, Z para o lado direito do atirador. A origem fica no eixo do cano,
// na face dianteira do receptor superior.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAU = Math.PI * 2;
const GRAU = Math.PI / 180;

const ESCALA = 0.0021; // unidades do marcador por milímetro (fuzil com ~1,8 marcador de comprimento)
const ALTURA_CANO = 300; // altura do eixo do cano acima do marcador, em mm
const DURACAO = 20; // duração da linha do tempo, em segundos
const CURSO = 95; // recuo do conjunto do ferrolho, em mm

const PINO_DIANTEIRO = [-14, -26];
const PINO_TRASEIRO = [-184, -26];
const EIXO_CAO = [-118, -36];
const EIXO_GATILHO = [-140, -40];

// ---------------------------------------------------------------- geometria
// Triangulação de um polígono simples (método de cortar "orelhas")
function triangular(pontos) {
  const n = pontos.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pontos[i], [x1, y1] = pontos[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  const indices = [...pontos.keys()];
  if (area < 0) indices.reverse();

  const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const dentro = (p, a, b, c) => cruz(a, b, p) >= 0 && cruz(b, c, p) >= 0 && cruz(c, a, p) >= 0;

  const triangulos = [];
  let voltas = 0;
  while (indices.length > 3 && voltas++ < 5000) {
    for (let i = 0; i < indices.length; i++) {
      const a = indices[(i + indices.length - 1) % indices.length];
      const b = indices[i];
      const c = indices[(i + 1) % indices.length];
      if (cruz(pontos[a], pontos[b], pontos[c]) <= 0) continue; // canto reentrante
      if (indices.some((j) => j !== a && j !== b && j !== c && dentro(pontos[j], pontos[a], pontos[b], pontos[c]))) continue;
      triangulos.push(a, b, c);
      indices.splice(i, 1);
      break;
    }
  }
  triangulos.push(...indices);
  return triangulos;
}

class Geometria {
  constructor() {
    this.posicoes = [];
    this.normais = [];
    this.indices = [];
  }

  vertice(x, y, z, nx, ny, nz) {
    this.posicoes.push(x, y, z);
    this.normais.push(nx, ny, nz);
    return this.posicoes.length / 3 - 1;
  }

  // Acrescenta um triângulo já orientado de acordo com as normais dos vértices
  // (a face da frente precisa estar em sentido anti-horário no glTF).
  triangulo(a, b, c) {
    const P = this.posicoes;
    const N = this.normais;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * fx + fy * fy + fz * fz < 1e-12) return; // triângulo sem área
    const mx = N[a * 3] + N[b * 3] + N[c * 3];
    const my = N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1];
    const mz = N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2];
    if (fx * mx + fy * my + fz * mz < 0) this.indices.push(a, c, b);
    else this.indices.push(a, b, c);
  }

  quadrilatero(a, b, c, d) {
    this.triangulo(a, b, c);
    this.triangulo(a, c, d);
  }

  // Tronco de cone em torno do eixo X (raios iguais = parede cilíndrica).
  // sinal +1 = normais para fora, -1 = para dentro.
  tronco(raio0, raio1, x0, x1, segmentos, sinal = 1) {
    const inclinacao = -(raio1 - raio0) / (x1 - x0);
    const comprimento = Math.hypot(inclinacao, 1);
    const base = this.posicoes.length / 3;
    for (let s = 0; s <= segmentos; s++) {
      const a = (s / segmentos) * TAU;
      const c = Math.cos(a), sn = Math.sin(a);
      const n = [(inclinacao / comprimento) * sinal, (c / comprimento) * sinal, (sn / comprimento) * sinal];
      this.vertice(x0, raio0 * c, raio0 * sn, ...n);
      this.vertice(x1, raio1 * c, raio1 * sn, ...n);
    }
    for (let s = 0; s < segmentos; s++) {
      const i = base + s * 2;
      this.quadrilatero(i, i + 1, i + 3, i + 2);
    }
    return this;
  }

  parede(raio, x0, x1, segmentos, sinal = 1) {
    return this.tronco(raio, raio, x0, x1, segmentos, sinal);
  }

  // Coroa plana (anel) na posição x, com normal ±X. Raio interno 0 = disco.
  coroa(raioInterno, raioExterno, x, segmentos, sinal) {
    const base = this.posicoes.length / 3;
    for (let s = 0; s <= segmentos; s++) {
      const a = (s / segmentos) * TAU;
      const c = Math.cos(a), sn = Math.sin(a);
      this.vertice(x, raioInterno * c, raioInterno * sn, sinal, 0, 0);
      this.vertice(x, raioExterno * c, raioExterno * sn, sinal, 0, 0);
    }
    for (let s = 0; s < segmentos; s++) {
      const i = base + s * 2;
      this.quadrilatero(i, i + 1, i + 3, i + 2);
    }
    return this;
  }

  cilindro(raio, x0, x1, segmentos, tampaInicial = true, tampaFinal = true) {
    this.parede(raio, x0, x1, segmentos, 1);
    if (tampaInicial) this.coroa(0, raio, x0, segmentos, -1);
    if (tampaFinal) this.coroa(0, raio, x1, segmentos, 1);
    return this;
  }

  tubo(raioExterno, raioInterno, x0, x1, segmentos) {
    this.parede(raioExterno, x0, x1, segmentos, 1);
    this.parede(raioInterno, x0, x1, segmentos, -1);
    this.coroa(raioInterno, raioExterno, x0, segmentos, -1);
    this.coroa(raioInterno, raioExterno, x1, segmentos, 1);
    return this;
  }

  caixa(x0, x1, y0, y1, z0, z1) {
    const face = (n, cantos) => {
      const v = cantos.map(([x, y, z]) => this.vertice(x, y, z, n[0], n[1], n[2]));
      this.quadrilatero(v[0], v[1], v[2], v[3]);
    };
    face([1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]);
    face([-1, 0, 0], [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]);
    face([0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]);
    face([0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    face([0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    face([0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]);
    return this;
  }

  // Perfil desenhado no plano XY (vista lateral) e extrudado ao longo de Z
  extrusao(pontos, z0, z1) {
    const n = pontos.length;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pontos[i], [x1, y1] = pontos[(i + 1) % n];
      area += x0 * y1 - x1 * y0;
    }
    const sentido = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pontos[i], [x1, y1] = pontos[(i + 1) % n];
      const comprimento = Math.hypot(x1 - x0, y1 - y0);
      const nx = (sentido * (y1 - y0)) / comprimento, ny = (-sentido * (x1 - x0)) / comprimento;
      const a = this.vertice(x0, y0, z0, nx, ny, 0);
      const b = this.vertice(x1, y1, z0, nx, ny, 0);
      const c = this.vertice(x1, y1, z1, nx, ny, 0);
      const d = this.vertice(x0, y0, z1, nx, ny, 0);
      this.quadrilatero(a, b, c, d);
    }
    const triangulos = triangular(pontos);
    for (const [z, nz] of [[z0, -1], [z1, 1]]) {
      const base = this.posicoes.length / 3;
      for (const [x, y] of pontos) this.vertice(x, y, z, 0, 0, nz);
      for (let i = 0; i < triangulos.length; i += 3) {
        this.triangulo(base + triangulos[i], base + triangulos[i + 1], base + triangulos[i + 2]);
      }
    }
    return this;
  }

  unir(outra) {
    const base = this.posicoes.length / 3;
    this.posicoes.push(...outra.posicoes);
    this.normais.push(...outra.normais);
    for (const i of outra.indices) this.indices.push(base + i);
    return this;
  }

  mover(dx, dy, dz) {
    for (let i = 0; i < this.posicoes.length; i += 3) {
      this.posicoes[i] += dx;
      this.posicoes[i + 1] += dy;
      this.posicoes[i + 2] += dz;
    }
    return this;
  }

  // Gira posições e normais em torno do eixo Y
  girarY(angulo) {
    const c = Math.cos(angulo), s = Math.sin(angulo);
    for (const lista of [this.posicoes, this.normais]) {
      for (let i = 0; i < lista.length; i += 3) {
        const x = lista[i], z = lista[i + 2];
        lista[i] = x * c + z * s;
        lista[i + 2] = -x * s + z * c;
      }
    }
    return this;
  }
}

// Polígono no plano YZ (seção transversal) extrudado ao longo de X
function extrusaoX(pontosYZ, x0, x1) {
  return new Geometria().extrusao(pontosYZ.map(([y, z]) => [-z, y]), x0, x1).girarY(Math.PI / 2);
}

// Polígono regular com faces planas em cima, embaixo e nos lados
function poligonoRegular(lados, apotema) {
  const raio = apotema / Math.cos(Math.PI / lados);
  return Array.from({ length: lados }, (_, k) => {
    const a = Math.PI / lados + (k / lados) * TAU;
    return [raio * Math.cos(a), raio * Math.sin(a)];
  });
}

// Estrela: contorno dos ressaltos de trancamento do ferrolho
function estrela(pontas, raioExterno, raioInterno) {
  return Array.from({ length: pontas * 2 }, (_, k) => {
    const a = (k / (pontas * 2)) * TAU;
    const raio = k % 2 === 0 ? raioExterno : raioInterno;
    return [raio * Math.cos(a), raio * Math.sin(a)];
  });
}

// Disco plano voltado para +Z (detalhes escuros na lateral direita)
function discoLateral(x, y, z, raio) {
  return new Geometria().coroa(0, raio, 0, 14, 1).girarY(-Math.PI / 2).mover(x, y, z);
}

const SEG = 24;

// ---------------------------------------------------------------- peças
function geoReceptorSuperior() {
  const g = extrusaoX(poligonoRegular(8, 17.5), -200, 0); // corpo
  g.caixa(-196, 0, 15, 32, -10.5, 10.5); // trilho superior
  g.caixa(PINO_DIANTEIRO[0] - 7, PINO_DIANTEIRO[0] + 7, -31, -15, -6, 6); // olhal dianteiro
  g.caixa(PINO_TRASEIRO[0] - 7, PINO_TRASEIRO[0] + 7, -31, -15, -6, 6); // olhal traseiro
  g.caixa(-122, -108, -7, 7, 15, 22); // defletor de estojos
  return g;
}

function geoJanelaDeEjecao() {
  return new Geometria().caixa(-100, -30, -7, 6.8, 17.4, 17.9);
}

function geoCano() {
  const g = new Geometria();
  g.cilindro(12.5, -25, 0, SEG); // extensão do cano, onde o ferrolho tranca
  g.cilindro(9, 0, 300, SEG, false, false);
  g.tronco(9, 7.5, 300, 312, SEG);
  g.cilindro(7.5, 312, 392, SEG, false, false);
  g.cilindro(11, 392, 434, SEG); // quebra-chama
  return g;
}

function geoBocaDoCano() {
  return new Geometria().coroa(0, 3.4, 434.4, 16, 1);
}

function geoSistemaDeGases() {
  const g = new Geometria();
  g.cilindro(14, 236, 262, SEG); // bloco de gases
  g.caixa(240, 258, 10, 21, -6, 6);
  g.unir(new Geometria().cilindro(2.6, -55, 250, 10).mover(0, 17, 0)); // tubo de gases
  return g;
}

function geoGuardaMao() {
  const g = new Geometria();
  g.tubo(24, 21.5, 4, 300, 28);
  g.caixa(4, 300, 22.5, 30, -10.5, 10.5); // trilho superior
  return g;
}

function geoTransportador() {
  const g = new Geometria();
  g.cilindro(13, -200, -45, SEG);
  g.caixa(-112, -55, 12, 22, -5, 5); // chave de gases
  return g;
}

function geoFerrolho() {
  const g = new Geometria();
  g.cilindro(8, -60, -20, 16);
  g.unir(extrusaoX(estrela(8, 10.4, 7.4), -20, -8)); // ressaltos de trancamento
  g.caixa(-44, -21, 7, 10.5, -2.5, 2.5); // extrator
  return g;
}

function geoAlavancaDeManejo() {
  const g = new Geometria();
  g.caixa(-205, -115, 17.5, 21.5, -7, 7);
  g.caixa(-216, -202, 18.5, 26, -23, 23);
  return g;
}

function geoReceptorInferior() {
  const g = new Geometria();
  g.extrusao(
    [
      [0, -19.5], [0, -33], [-12, -36], [-16, -82], [-80, -76], [-84, -48], [-160, -48],
      [-166, -56], [-194, -56], [-208, -42], [-222, -36], [-222, 17], [-200, 17], [-200, -19.5],
    ],
    -13,
    13,
  );
  g.extrusao([[-80, -76], [-80, -80], [-170, -70], [-170, -66]], -4, 4); // guarda-mato
  g.cilindro(14.5, -402, -222, SEG); // tubo do amortecedor
  return g;
}

function geoPunho() {
  return new Geometria().extrusao([[-164, -56], [-194, -56], [-234, -136], [-206, -146]], -11, 11);
}

function geoDetalhesDoInferior() {
  const g = new Geometria();
  g.unir(discoLateral(PINO_DIANTEIRO[0], PINO_DIANTEIRO[1], 13.3, 4.2));
  g.unir(discoLateral(PINO_TRASEIRO[0], PINO_TRASEIRO[1], 13.3, 4.2));
  g.unir(discoLateral(-62, -40, 13.3, 5)); // retém do carregador
  return g;
}

function geoCoronha() {
  return new Geometria().extrusao(
    [[-255, 17], [-402, 17], [-414, 10], [-414, -112], [-398, -120], [-376, -104], [-340, -44], [-255, -24]],
    -16,
    16,
  );
}

function geoCarregador() {
  return new Geometria().extrusao(
    [[-18, -24], [-76, -24], [-76, -86], [-70, -142], [-56, -200], [6, -194], [-8, -140], [-16, -86]],
    -11,
    11,
  );
}

// Cão e gatilho são desenhados em relação ao próprio eixo de giro
function geoCao() {
  return new Geometria().extrusao([[-5, -6], [5, -6], [7, 30], [3, 38], [-5, 38], [-6, 30]], -3, 3);
}

function geoGatilho() {
  return new Geometria().extrusao(
    [[-9, 5], [12, 5], [12, -3], [3, -6], [0, -26], [-6, -27], [-5, -8], [-9, -4]],
    -3,
    3,
  );
}

function geoAmortecedor() {
  const g = new Geometria();
  g.cilindro(12, -206, -200, 20);
  g.cilindro(8.5, -282, -206, 16, true, false);
  return g;
}

// Mola desenhada como anéis; a origem fica no fundo do tubo, para comprimir por escala
const FUNDO_DO_TUBO = -398;
const COMPRIMENTO_DA_MOLA = 188;
function geoMola() {
  const g = new Geometria();
  const aneis = 14;
  for (let k = 0; k < aneis; k++) {
    const x = 2 + ((COMPRIMENTO_DA_MOLA - 2) * k) / (aneis - 1);
    g.tubo(12, 9.5, x - 1.5, x + 1.5, 10);
  }
  return g;
}

// Cartucho desenhado com a base na origem
function geoEstojo() {
  const g = new Geometria();
  g.cilindro(4.8, 0, 37, 12, true, false);
  g.tronco(4.8, 3.3, 37, 42, 12);
  g.cilindro(3.3, 42, 45, 12, false, true);
  return g;
}

function geoProjetil() {
  const g = new Geometria();
  g.cilindro(2.85, 43, 50, 12, true, false);
  g.tronco(2.85, 0.7, 50, 57, 12);
  g.coroa(0, 0.7, 57, 12, 1);
  return g;
}

// Pino ao longo de Z, com a cabeça do lado direito
function geoPino() {
  const g = new Geometria();
  g.cilindro(3.3, -14, 14, 12);
  g.cilindro(5, 14, 16, 12);
  return g.girarY(-Math.PI / 2);
}

// ---------------------------------------------------------------- montagem do glTF
const gltf = {
  asset: { version: '2.0', generator: 'ATIVIDADE_WEBAR ferramentas/gerar-modelo.mjs' },
  scene: 0,
  scenes: [{ name: 'Cena', nodes: [0] }],
  nodes: [
    { name: 'AR15', translation: [0, ALTURA_CANO * ESCALA, 0], scale: [ESCALA, ESCALA, ESCALA], children: [] },
  ],
  meshes: [],
  materials: [],
  accessors: [],
  bufferViews: [],
  buffers: [],
  animations: [],
};
const blocos = [];
let tamanhoBinario = 0;

function vista(dados, alvo) {
  const bytes = Buffer.from(dados.buffer, dados.byteOffset, dados.byteLength);
  const sobra = (4 - (bytes.length % 4)) % 4;
  gltf.bufferViews.push({
    buffer: 0,
    byteOffset: tamanhoBinario,
    byteLength: bytes.length,
    ...(alvo ? { target: alvo } : {}),
  });
  blocos.push(bytes, Buffer.alloc(sobra));
  tamanhoBinario += bytes.length + sobra;
  return gltf.bufferViews.length - 1;
}

function acessor(dados, tipo, componente, { alvo, limites = false } = {}) {
  const tamanho = { SCALAR: 1, VEC3: 3, VEC4: 4 }[tipo];
  const a = { bufferView: vista(dados, alvo), componentType: componente, count: dados.length / tamanho, type: tipo };
  if (limites) {
    a.min = Array(tamanho).fill(Infinity);
    a.max = Array(tamanho).fill(-Infinity);
    for (let i = 0; i < dados.length; i++) {
      const k = i % tamanho;
      if (dados[i] < a.min[k]) a.min[k] = dados[i];
      if (dados[i] > a.max[k]) a.max[k] = dados[i];
    }
  }
  gltf.accessors.push(a);
  return gltf.accessors.length - 1;
}

const FLOAT = 5126, USHORT = 5123, ARRAY_BUFFER = 34962, ELEMENT_ARRAY_BUFFER = 34963;
let totalTriangulos = 0, totalVertices = 0;

function material(nome, cor, metalico, rugosidade) {
  gltf.materials.push({
    name: nome,
    pbrMetallicRoughness: { baseColorFactor: [...cor, 1], metallicFactor: metalico, roughnessFactor: rugosidade },
  });
  return gltf.materials.length - 1;
}

function malha(nome, partes) {
  const primitives = partes.map(([geometria, m]) => {
    totalTriangulos += geometria.indices.length / 3;
    totalVertices += geometria.posicoes.length / 3;
    return {
      attributes: {
        POSITION: acessor(new Float32Array(geometria.posicoes), 'VEC3', FLOAT, { alvo: ARRAY_BUFFER, limites: true }),
        NORMAL: acessor(new Float32Array(geometria.normais), 'VEC3', FLOAT, { alvo: ARRAY_BUFFER }),
      },
      indices: acessor(new Uint16Array(geometria.indices), 'SCALAR', USHORT, { alvo: ELEMENT_ARRAY_BUFFER }),
      material: m,
    };
  });
  gltf.meshes.push({ name: nome, primitives });
  return gltf.meshes.length - 1;
}

// Cria um nó. "partes" é a lista de [geometria, material]; sem partes, é só um grupo.
function no(nome, { partes, pai = 0, translacao = [0, 0, 0] } = {}) {
  const novo = { name: nome, translation: translacao };
  if (partes) novo.mesh = malha(nome, partes);
  gltf.nodes.push(novo);
  const indice = gltf.nodes.length - 1;
  (gltf.nodes[pai].children ??= []).push(indice);
  return indice;
}

// ---------------------------------------------------------------- materiais
const matSuperior = material('AluminioAnodizado', [0.24, 0.25, 0.28], 0.7, 0.5);
const matInferior = material('AluminioEscuro', [0.19, 0.2, 0.23], 0.7, 0.5);
const matPolimero = material('PolimeroAreia', [0.58, 0.47, 0.33], 0, 0.75);
const matAco = material('AcoDoCano', [0.32, 0.33, 0.36], 0.9, 0.4);
const matTransportador = material('AcoPolido', [0.78, 0.79, 0.82], 1, 0.28);
const matFerrolho = material('AcoDoFerrolho', [0.58, 0.6, 0.64], 1, 0.35);
const matAlavanca = material('AcoFosco', [0.34, 0.35, 0.38], 0.8, 0.5);
const matPino = material('AcoDoPino', [0.72, 0.73, 0.76], 1, 0.3);
const matDisparo = material('MecanismoDeDisparo', [0.9, 0.42, 0.1], 0.3, 0.5);
const matAmortecedor = material('Amortecedor', [0.72, 0.73, 0.76], 0.9, 0.35);
const matMola = material('Mola', [0.2, 0.62, 0.55], 0.5, 0.4);
const matLatao = material('Latao', [0.86, 0.66, 0.26], 1, 0.3);
const matCobre = material('Cobre', [0.8, 0.45, 0.25], 1, 0.35);
const matEscuro = material('Escuro', [0.02, 0.02, 0.025], 0, 1);

// ---------------------------------------------------------------- hierarquia de peças
// Conjunto inferior (fica parado)
no('ReceptorInferior', {
  partes: [[geoReceptorInferior(), matInferior], [geoPunho(), matPolimero], [geoDetalhesDoInferior(), matEscuro]],
});
no('Coronha', { partes: [[geoCoronha(), matPolimero]] });
const noGatilho = no('Gatilho', { partes: [[geoGatilho(), matDisparo]], translacao: [...EIXO_GATILHO, 0] });
const noCao = no('Cao', { partes: [[geoCao(), matDisparo]], translacao: [...EIXO_CAO, 0] });
const noAmortecedor = no('Amortecedor', { partes: [[geoAmortecedor(), matAmortecedor]] });
const noMola = no('MolaRecuperadora', { partes: [[geoMola(), matMola]], translacao: [FUNDO_DO_TUBO, 0, 0] });
const noPinoDianteiro = no('PinoDianteiro', { partes: [[geoPino(), matPino]], translacao: [...PINO_DIANTEIRO, 0] });
const noPinoTraseiro = no('PinoTraseiro', { partes: [[geoPino(), matPino]], translacao: [...PINO_TRASEIRO, 0] });
const noCarregador = no('Carregador', { partes: [[geoCarregador(), matPolimero]] });

// Munição: o primeiro cartucho é separado em estojo e projétil; o segundo é uma peça só
const noEstojo = no('Estojo', { partes: [[geoEstojo(), matLatao]] });
const noProjetil = no('Projetil', { partes: [[geoProjetil(), matCobre]] });
const noCartucho2 = no('Cartucho2', { partes: [[geoEstojo(), matLatao], [geoProjetil(), matCobre]] });

// Conjunto superior: um grupo com a origem no pino dianteiro, em torno do qual ele gira.
// As peças de dentro ficam deslocadas de volta, para continuarem nas coordenadas do fuzil.
const noSuperior = no('ConjuntoSuperior', { translacao: [...PINO_DIANTEIRO, 0] });
const DE_VOLTA = [-PINO_DIANTEIRO[0], -PINO_DIANTEIRO[1], 0];
no('ReceptorSuperior', {
  pai: noSuperior,
  translacao: DE_VOLTA,
  partes: [[geoReceptorSuperior(), matSuperior], [geoJanelaDeEjecao(), matEscuro]],
});
no('Cano', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoCano(), matAco], [geoBocaDoCano(), matEscuro]] });
no('TuboGases', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoSistemaDeGases(), matAco]] });
no('GuardaMao', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoGuardaMao(), matPolimero]] });
const noAlavanca = no('AlavancaManejo', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoAlavancaDeManejo(), matAlavanca]] });
const noTransportador = no('ConjuntoFerrolho', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoTransportador(), matTransportador]] });
const noFerrolho = no('Ferrolho', { pai: noTransportador, partes: [[geoFerrolho(), matFerrolho]] });

// ---------------------------------------------------------------- linha do tempo
// Uma única animação, "Sequencia". Cada passo do roteiro toca um trecho dela.
//   Montagem:        0 a 2,5 ferrolho e alavanca | 2,5 a 5 encaixe dianteiro | 5 a 7,5 fechamento
//   Funcionamento:   8 a 10 carregador | 10 a 13,5 alimentação | 13,5 a 15,5 disparo
//                    15,5 a 18 extração e ejeção | 18 a 20 retorno
const suave = (u) => u * u * (3 - 2 * u);
const limitar = (v, minimo = 0, maximo = 1) => Math.min(maximo, Math.max(minimo, v));
const arredondar = (t) => +t.toFixed(4);

// Valor que muda ao longo do tempo. chaves: [tempo, valor] ou [tempo, valor, 'linear'].
// Entre duas chaves a mudança é suave (acelera e freia), a não ser que seja 'linear'.
class Curva {
  constructor(chaves) {
    this.chaves = [...chaves].sort((a, b) => a[0] - b[0]);
    if (this.chaves[0][0] > 0) this.chaves.unshift([0, this.chaves[0][1]]);
    if (this.chaves.at(-1)[0] < DURACAO) this.chaves.push([DURACAO, this.chaves.at(-1)[1]]);
  }

  // Curva calculada por uma função, amostrada nos tempos dados
  static de(tempos, funcao) {
    return new Curva(tempos.map((t) => [t, funcao(t), 'linear']));
  }

  valor(t) {
    const chaves = this.chaves;
    if (t <= chaves[0][0]) return chaves[0][1];
    for (let i = 1; i < chaves.length; i++) {
      const [t1, v1, modo] = chaves[i];
      if (t > t1) continue;
      const [t0, v0] = chaves[i - 1];
      if (t1 === t0) return v1;
      const u = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * (modo === 'linear' ? u : suave(u));
    }
    return chaves.at(-1)[1];
  }

  tempos(amostras = 8) {
    const tempos = new Set();
    for (let i = 1; i < this.chaves.length; i++) {
      const [t0, v0] = this.chaves[i - 1];
      const [t1, v1, modo] = this.chaves[i];
      tempos.add(arredondar(t0));
      tempos.add(arredondar(t1));
      if (v0 !== v1 && modo !== 'linear') {
        for (let k = 1; k < amostras; k++) tempos.add(arredondar(t0 + ((t1 - t0) * k) / amostras));
      }
    }
    return tempos;
  }
}

const curva = (v) => (v instanceof Curva ? v : new Curva([[0, v]]));
const uniaoDosTempos = (curvas) => [...new Set(curvas.flatMap((c) => [...c.tempos()]))].sort((a, b) => a - b);
const tempoRegular = (inicio, fim, passo = 0.04) => {
  const tempos = [];
  for (let t = inicio; t < fim - 1e-9; t += passo) tempos.push(arredondar(t));
  tempos.push(arredondar(fim));
  return tempos;
};

const animacao = { name: 'Sequencia', samplers: [], channels: [] };
const CAMPO = { translation: 'translation', rotation: 'rotation', scale: 'scale' };

function canal(indiceNo, caminho, tempos, valores, tamanho) {
  // Remove as amostras repetidas no meio dos trechos parados
  const t = [], v = [];
  const igual = (i, j) => {
    for (let k = 0; k < tamanho; k++) if (Math.abs(valores[i * tamanho + k] - valores[j * tamanho + k]) > 1e-7) return false;
    return true;
  };
  for (let i = 0; i < tempos.length; i++) {
    if (i > 0 && i < tempos.length - 1 && igual(i, i - 1) && igual(i, i + 1)) continue;
    t.push(tempos[i]);
    v.push(...valores.slice(i * tamanho, (i + 1) * tamanho));
  }
  animacao.samplers.push({
    input: acessor(new Float32Array(t), 'SCALAR', FLOAT, { limites: true }),
    output: acessor(new Float32Array(v), tamanho === 4 ? 'VEC4' : 'VEC3', FLOAT),
    interpolation: 'LINEAR',
  });
  animacao.channels.push({ sampler: animacao.samplers.length - 1, target: { node: indiceNo, path: caminho } });
  gltf.nodes[indiceNo][CAMPO[caminho]] = v.slice(0, tamanho); // pose inicial = instante zero
}

// Translação somada à posição de base do nó
function animarTranslacao(indiceNo, dx, dy = 0, dz = 0) {
  const base = gltf.nodes[indiceNo].translation;
  const curvas = [curva(dx), curva(dy), curva(dz)];
  const tempos = uniaoDosTempos(curvas);
  canal(indiceNo, 'translation', tempos, tempos.flatMap((t) => curvas.map((c, k) => base[k] + c.valor(t))), 3);
}

function animarEscala(indiceNo, ex, ey = 1, ez = 1) {
  const curvas = [curva(ex), curva(ey), curva(ez)];
  const tempos = uniaoDosTempos(curvas);
  canal(indiceNo, 'scale', tempos, tempos.flatMap((t) => curvas.map((c) => c.valor(t))), 3);
}

const quaternio = ([x, y, z], graus) => {
  const metade = (graus * GRAU) / 2, s = Math.sin(metade);
  return [x * s, y * s, z * s, Math.cos(metade)];
};
const multiplicar = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];

// Rotação dada por uma função do tempo que devolve um quatérnio
function animarRotacao(indiceNo, tempos, funcao) {
  const valores = [];
  let anterior = null;
  for (const t of tempos) {
    let q = funcao(t);
    if (anterior && q[0] * anterior[0] + q[1] * anterior[1] + q[2] * anterior[2] + q[3] * anterior[3] < 0) q = q.map((c) => -c);
    valores.push(...q);
    anterior = q;
  }
  canal(indiceNo, 'rotation', tempos, valores, 4);
}

function animarGiro(indiceNo, eixo, graus) {
  const c = curva(graus);
  animarRotacao(indiceNo, [...c.tempos()].sort((a, b) => a - b), (t) => quaternio(eixo, c.valor(t)));
}

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

// --- montagem
animarTranslacao(noSuperior, new Curva([[2.5, 40], [4.2, 0]]), new Curva([[2.5, 150], [4.2, 0]]));
animarGiro(noSuperior, Z, new Curva([[2.5, 0], [4.2, -20], [5.2, -20], [6.6, 0]])); // aberto = traseira levantada
animarTranslacao(noPinoDianteiro, 0, 0, new Curva([[4.3, 70], [5, 0]]));
animarTranslacao(noPinoTraseiro, 0, 0, new Curva([[6.7, 70], [7.4, 0]]));

// --- recuo do conjunto do ferrolho durante o funcionamento (0 = fechado, -CURSO = todo atrás)
const recuo = new Curva([
  [10, 0], [11, -CURSO], [11.4, -CURSO], [12.4, 0], // manejo: puxar e soltar a alavanca
  [15.6, 0], [16.4, -CURSO], // recuo pelos gases
  [18.2, -CURSO], [19, 0], // retorno pela mola
]);
animarTranslacao(noTransportador, new Curva([[1, -260], [2.2, 0], ...recuo.chaves.slice(1, -1)]));
animarTranslacao(noAlavanca, new Curva([[0.2, -230], [1.1, 0], [10, 0], [11, -CURSO], [11.4, -CURSO], [12.4, 0]]));
animarTranslacao(noAmortecedor, recuo);
animarEscala(noMola, Curva.de([...recuo.tempos()].sort((a, b) => a - b), (t) => 1 + recuo.valor(t) / COMPRIMENTO_DA_MOLA));

// --- ferrolho: avança 8 mm e gira 22,5° em relação ao transportador quando destranca
const destrancado = new Curva([
  [2, 1], [2.2, 0],
  [10, 0], [10.2, 1], [12.2, 1], [12.4, 0],
  [15.6, 0], [15.8, 1], [18.8, 1], [19, 0],
]);
animarTranslacao(noFerrolho, Curva.de([...destrancado.tempos()].sort((a, b) => a - b), (t) => 8 * destrancado.valor(t)));
animarGiro(noFerrolho, X, Curva.de([...destrancado.tempos()].sort((a, b) => a - b), (t) => 22.5 * destrancado.valor(t)));
const faceDoFerrolho = (t) => -8 + recuo.valor(t) + 8 * destrancado.valor(t);

// --- mecanismo de disparo: o cão fica armado (deitado para trás) e cai ao acionar o gatilho
animarGiro(noCao, Z, new Curva([[14, 95], [14.12, 0, 'linear'], [15.8, 0], [16.15, 95]]));
animarGiro(noGatilho, Z, new Curva([[13.6, 0], [13.95, -12], [18.2, -12], [18.6, 0]]));

// --- carregador e munição
const carregadorFora = new Curva([[8.2, -80], [9.6, 0]]);
animarTranslacao(noCarregador, 0, carregadorFora);

// Posição da base de um cartucho empurrado pelo ferrolho, do carregador até a câmara
function alimentacao(t, alturaNoCarregador) {
  const x = limitar(faceDoFerrolho(t), -70, -8);
  const k = suave(limitar((x + 70) / 30));
  return { x, y: alturaNoCarregador * (1 - k), inclinacao: 4 * (1 - k) + 5 * Math.sin(Math.PI * limitar((x + 70) / 62)) };
}

const temposDaMunicao = [0, ...tempoRegular(8, DURACAO)];
const INSTANTE_DO_DISPARO = 14.15;

// Primeiro cartucho: sobe com o carregador, é alimentado e disparado
function cartucho1(t) {
  if (t < 11.4) return { x: -70, y: -19 + carregadorFora.valor(t), inclinacao: 4 };
  if (t < 12.4) return alimentacao(t, -19);
  return { x: -8, y: 0, inclinacao: 0 };
}

// O estojo vazio volta preso ao ferrolho e é ejetado para a direita
const inicioDaEjecao = tempoRegular(15.6, 16.4, 0.01).find((t) => faceDoFerrolho(t) <= -62);
const DURACAO_DA_EJECAO = 0.55;
function estojo(t) {
  if (t < 15.6) return { ...cartucho1(t), z: 0, giro: 0, escala: 1 };
  if (t < inicioDaEjecao) return { x: faceDoFerrolho(t), y: 0, z: 0, inclinacao: 0, giro: 0, escala: 1 };
  const w = limitar((t - inicioDaEjecao) / DURACAO_DA_EJECAO);
  return {
    x: faceDoFerrolho(inicioDaEjecao) - 45 * w,
    y: 95 * w - 60 * w * w,
    z: 280 * w,
    inclinacao: 0,
    giro: 500 * w,
    escala: 1 - limitar((w - 0.75) / 0.25),
  };
}
animarTranslacao(
  noEstojo,
  Curva.de(temposDaMunicao, (t) => estojo(t).x),
  Curva.de(temposDaMunicao, (t) => estojo(t).y),
  Curva.de(temposDaMunicao, (t) => estojo(t).z),
);
animarRotacao(noEstojo, temposDaMunicao, (t) => multiplicar(quaternio(Y, estojo(t).giro), quaternio(Z, estojo(t).inclinacao)));
{
  const escala = Curva.de(temposDaMunicao, (t) => Math.max(estojo(t).escala, 0.001));
  animarEscala(noEstojo, escala, escala, escala);
}

// O projétil percorre o cano e some depois da boca
function projetil(t) {
  if (t < INSTANTE_DO_DISPARO) return { ...cartucho1(t), escala: 1 };
  const w = limitar((t - INSTANTE_DO_DISPARO) / 0.35);
  return { x: -8 + 480 * w, y: 0, inclinacao: 0, escala: w < 0.92 ? 1 : 0.001 };
}
const temposDoProjetil = [...new Set([...temposDaMunicao, ...tempoRegular(14.1, 14.6, 0.01)])].sort((a, b) => a - b);
animarTranslacao(
  noProjetil,
  Curva.de(temposDoProjetil, (t) => projetil(t).x),
  Curva.de(temposDoProjetil, (t) => projetil(t).y),
);
animarGiro(noProjetil, Z, Curva.de(temposDoProjetil, (t) => projetil(t).inclinacao));
{
  const escala = Curva.de(temposDoProjetil, (t) => projetil(t).escala);
  animarEscala(noProjetil, escala, escala, escala);
}

// Segundo cartucho: sobe no carregador quando o primeiro sai e é alimentado no retorno
const subidaNoCarregador = new Curva([[12.4, -29.5], [12.9, -19]]);
function cartucho2(t) {
  if (t < 18.2) return { x: -70, y: subidaNoCarregador.valor(t) + carregadorFora.valor(t), inclinacao: 4 };
  if (t < 19) return alimentacao(t, -19);
  return { x: -8, y: 0, inclinacao: 0 };
}
animarTranslacao(
  noCartucho2,
  Curva.de(temposDaMunicao, (t) => cartucho2(t).x),
  Curva.de(temposDaMunicao, (t) => cartucho2(t).y),
);
animarGiro(noCartucho2, Z, Curva.de(temposDaMunicao, (t) => cartucho2(t).inclinacao));

gltf.animations.push(animacao);

// ---------------------------------------------------------------- escrita do .glb
gltf.buffers.push({ byteLength: tamanhoBinario });
let json = Buffer.from(JSON.stringify(gltf), 'utf8');
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const binario = Buffer.concat(blocos);

const cabecalho = Buffer.alloc(12);
cabecalho.writeUInt32LE(0x46546c67, 0); // "glTF"
cabecalho.writeUInt32LE(2, 4);
cabecalho.writeUInt32LE(12 + 8 + json.length + 8 + binario.length, 8);
const blocoJson = Buffer.alloc(8);
blocoJson.writeUInt32LE(json.length, 0);
blocoJson.writeUInt32LE(0x4e4f534a, 4); // "JSON"
const blocoBin = Buffer.alloc(8);
blocoBin.writeUInt32LE(binario.length, 0);
blocoBin.writeUInt32LE(0x004e4942, 4); // "BIN"

const destino = resolve(dirname(fileURLToPath(import.meta.url)), '../assets/modelos/ar15.glb');
mkdirSync(dirname(destino), { recursive: true });
const arquivo = Buffer.concat([cabecalho, blocoJson, json, blocoBin, binario]);
writeFileSync(destino, arquivo);

console.log(`Modelo gerado: ${destino}`);
console.log(`  ${gltf.nodes.length - 1} nós, ${gltf.meshes.length} malhas, ${gltf.materials.length} materiais`);
console.log(`  ${totalVertices} vértices, ${totalTriangulos} triângulos`);
console.log(`  animação "${animacao.name}": ${animacao.channels.length} canais, ${DURACAO} s`);
console.log(`  tamanho: ${(arquivo.length / 1024).toFixed(1)} KB`);
