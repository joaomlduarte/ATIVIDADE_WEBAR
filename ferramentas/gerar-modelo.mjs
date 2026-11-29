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
const DURACAO = 24.5; // duração da linha do tempo, em segundos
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

  // Perfil desenhado no plano XY (vista lateral) e extrudado ao longo de Z.
  // "chanfro" quebra as arestas das duas faces, o que dá brilho nas bordas e tira
  // o aspecto de bloco. Cantos suaves do perfil (menos de ~50°) recebem normais
  // contínuas, para as curvas não parecerem facetadas.
  extrusao(pontos, z0, z1, chanfro = 0) {
    const n = pontos.length;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pontos[i], [x1, y1] = pontos[(i + 1) % n];
      area += x0 * y1 - x1 * y0;
    }
    const sentido = area > 0 ? 1 : -1;

    // Normal de cada aresta, apontando para fora
    const normais = [];
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pontos[i], [x1, y1] = pontos[(i + 1) % n];
      const comprimento = Math.hypot(x1 - x0, y1 - y0);
      normais.push(
        comprimento > 1e-9
          ? [(sentido * (y1 - y0)) / comprimento, (-sentido * (x1 - x0)) / comprimento]
          : normais.at(-1) ?? [1, 0],
      );
    }
    const normalNoCanto = (aresta, vizinha) => {
      const a = normais[aresta], b = normais[vizinha];
      if (a[0] * b[0] + a[1] * b[1] < 0.64) return a; // canto vivo
      const mx = a[0] + b[0], my = a[1] + b[1], m = Math.hypot(mx, my);
      return [mx / m, my / m];
    };

    // Contorno recuado, usado nas duas faces quando há chanfro
    const internos = pontos.map((p, i) => {
      if (!chanfro) return p;
      const a = normais[(i + n - 1) % n], b = normais[i];
      const fator = chanfro / Math.max(1 + a[0] * b[0] + a[1] * b[1], 0.35);
      return [p[0] - (a[0] + b[0]) * fator, p[1] - (a[1] + b[1]) * fator];
    });

    const za = z0 + chanfro, zb = z1 - chanfro;
    const R = Math.SQRT1_2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [x0, y0] = pontos[i], [x1, y1] = pontos[j];
      const n0 = normalNoCanto(i, (i + n - 1) % n), n1 = normalNoCanto(i, j);
      this.quadrilatero(
        this.vertice(x0, y0, za, n0[0], n0[1], 0),
        this.vertice(x1, y1, za, n1[0], n1[1], 0),
        this.vertice(x1, y1, zb, n1[0], n1[1], 0),
        this.vertice(x0, y0, zb, n0[0], n0[1], 0),
      );
      if (!chanfro) continue;
      const [u0, v0] = internos[i], [u1, v1] = internos[j];
      for (const [zFora, zFace, nz] of [[za, z0, -1], [zb, z1, 1]]) {
        this.quadrilatero(
          this.vertice(x0, y0, zFora, n0[0] * R, n0[1] * R, nz * R),
          this.vertice(x1, y1, zFora, n1[0] * R, n1[1] * R, nz * R),
          this.vertice(u1, v1, zFace, n1[0] * R, n1[1] * R, nz * R),
          this.vertice(u0, v0, zFace, n0[0] * R, n0[1] * R, nz * R),
        );
      }
    }

    const triangulos = triangular(internos);
    for (const [z, nz] of [[z0, -1], [z1, 1]]) {
      const base = this.posicoes.length / 3;
      for (const [x, y] of internos) this.vertice(x, y, z, 0, 0, nz);
      for (let i = 0; i < triangulos.length; i += 3) {
        this.triangulo(base + triangulos[i], base + triangulos[i + 1], base + triangulos[i + 2]);
      }
    }
    return this;
  }

  // Sólido de revolução em torno do eixo X. perfil: [x, raio], com x crescente
  // (o lado de fora fica à esquerda de quem percorre o perfil). Com "suave", as
  // normais são contínuas ao longo do perfil, para ogivas e arredondamentos.
  revolucao(perfil, segmentos = SEG, { suave = false, tampas = true } = {}) {
    const trechos = [];
    for (let i = 0; i < perfil.length - 1; i++) {
      const [x0, r0] = perfil[i], [x1, r1] = perfil[i + 1];
      const comprimento = Math.hypot(x1 - x0, r1 - r0);
      if (comprimento > 1e-9) trechos.push({ x0, r0, x1, r1, n: [-(r1 - r0) / comprimento, (x1 - x0) / comprimento] });
    }
    const media = (a, b) => {
      const m = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [(a[0] + b[0]) / m, (a[1] + b[1]) / m];
    };
    trechos.forEach((t, i) => {
      const n0 = suave && i > 0 ? media(trechos[i - 1].n, t.n) : t.n;
      const n1 = suave && i < trechos.length - 1 ? media(t.n, trechos[i + 1].n) : t.n;
      const base = this.posicoes.length / 3;
      for (let s = 0; s <= segmentos; s++) {
        const a = (s / segmentos) * TAU;
        const c = Math.cos(a), sn = Math.sin(a);
        this.vertice(t.x0, t.r0 * c, t.r0 * sn, n0[0], n0[1] * c, n0[1] * sn);
        this.vertice(t.x1, t.r1 * c, t.r1 * sn, n1[0], n1[1] * c, n1[1] * sn);
      }
      for (let s = 0; s < segmentos; s++) {
        const k = base + s * 2;
        this.quadrilatero(k, k + 1, k + 3, k + 2);
      }
    });
    if (tampas) {
      const [xi, ri] = perfil[0], [xf, rf] = perfil.at(-1);
      if (ri > 0) this.coroa(0, ri, xi, segmentos, -1);
      if (rf > 0) this.coroa(0, rf, xf, segmentos, 1);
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

  // Gira posições e normais em torno do eixo X (ângulo positivo leva +Y para +Z)
  girarX(angulo) {
    const c = Math.cos(angulo), s = Math.sin(angulo);
    for (const lista of [this.posicoes, this.normais]) {
      for (let i = 0; i < lista.length; i += 3) {
        const y = lista[i + 1], z = lista[i + 2];
        lista[i + 1] = y * c - z * s;
        lista[i + 2] = y * s + z * c;
      }
    }
    return this;
  }
}

// Polígono no plano YZ (seção transversal) extrudado ao longo de X
function extrusaoX(pontosYZ, x0, x1, chanfro = 0) {
  return new Geometria().extrusao(pontosYZ.map(([y, z]) => [-z, y]), x0, x1, chanfro).girarY(Math.PI / 2);
}

// Polígono no plano XZ (vista de cima) extrudado ao longo de Y
function extrusaoY(pontosXZ, y0, y1, chanfro = 0) {
  return new Geometria().extrusao(pontosXZ.map(([x, z]) => [x, -z]), y0, y1, chanfro).girarX(-Math.PI / 2);
}

// Arredonda os cantos de um polígono. "raio" é um número ou uma lista (um por canto).
function suavizarCantos(pontos, raio, passos = 4) {
  const n = pontos.length, saida = [];
  for (let i = 0; i < n; i++) {
    const p = pontos[i], a = pontos[(i + n - 1) % n], b = pontos[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const d = Math.min(Array.isArray(raio) ? raio[i] : raio, la * 0.45, lb * 0.45);
    if (!(d > 0.01)) {
      saida.push(p);
      continue;
    }
    const ini = [p[0] + ((a[0] - p[0]) * d) / la, p[1] + ((a[1] - p[1]) * d) / la];
    const fim = [p[0] + ((b[0] - p[0]) * d) / lb, p[1] + ((b[1] - p[1]) * d) / lb];
    for (let k = 0; k <= passos; k++) {
      const t = k / passos, u = 1 - t;
      saida.push([u * u * ini[0] + 2 * u * t * p[0] + t * t * fim[0], u * u * ini[1] + 2 * u * t * p[1] + t * t * fim[1]]);
    }
  }
  return saida;
}

const retangulo = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// Caixa com as arestas quebradas (perfil XY arredondado e faces Z chanfradas)
function bloco(x0, x1, y0, y1, z0, z1, raio = 1, chanfro = raio) {
  return new Geometria().extrusao(suavizarCantos(retangulo(x0, x1, y0, y1), raio, 2), z0, z1, chanfro);
}

// Trilho Picatinny ao longo de X: base contínua e ressaltos em cauda de andorinha
function trilho(x0, x1, yBase, yTopo) {
  const y = yTopo - 5.5;
  const g = new Geometria().caixa(x0, x1, yBase, y, -8, 8);
  const ressalto = [[y, -8], [y + 1.6, -10.6], [y + 3.6, -10.6], [y + 5.5, -8.8], [y + 5.5, 8.8], [y + 3.6, 10.6], [y + 1.6, 10.6], [y, 8]];
  for (let x = x0 + 1.5; x + 5.2 <= x1; x += 10) g.unir(extrusaoX(ressalto, x, x + 5.2, 0.5));
  return g;
}

// Rebaixo escuro sobre uma superfície cilíndrica em torno de X (rasgos e janelas).
// angulo em graus, medido a partir do alto (+Y) em direção ao lado direito (+Z).
function rasgo(x0, x1, largura, raio, angulo) {
  const contorno = suavizarCantos(retangulo(x0, x1, -largura / 2, largura / 2), largura * 0.45, 3);
  return extrusaoY(contorno, raio - 0.6, raio + 0.2).girarX(angulo * GRAU);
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

// Disco plano na lateral (cabeças de pino e botões). lado +1 = direito (+Z), -1 = esquerdo.
function discoLateral(x, y, z, raio, lado = 1) {
  return new Geometria().coroa(0, raio, 0, 16, 1).girarY((-lado * Math.PI) / 2).mover(x, y, z);
}

const SEG = 36;

// ---------------------------------------------------------------- peças
// Seção transversal do receptor superior: reta embaixo, bem arredondada em cima
const SECAO_DO_SUPERIOR = suavizarCantos([[-19.5, -15], [-19.5, 15], [17.5, 15], [17.5, -15]], [3, 3, 10, 10], 6);

function geoReceptorSuperior() {
  const g = extrusaoX(SECAO_DO_SUPERIOR, -200, 0, 1.2); // corpo
  g.unir(trilho(-196, -1, 16, 30)); // trilho superior
  for (const [x] of [PINO_DIANTEIRO, PINO_TRASEIRO]) {
    g.extrusao(suavizarCantos(retangulo(x - 8, x + 8, -33, -15), [6, 6, 0, 0], 4), -6, 6, 0.8); // olhais dos pinos
  }
  g.unir(extrusaoY(suavizarCantos([[-126, 14], [-104, 14], [-104, 19], [-112, 23], [-126, 19]], 1.5, 2), -9, 9, 1.5)); // defletor de estojos
  g.unir(new Geometria().revolucao([[-210, 6.2], [-209, 7], [-199, 7], [-199, 5.2], [-164, 5.2], [-162, 4]], 20).mover(0, 4, 16.5)); // auxiliar de fechamento
  g.unir(new Geometria().cilindro(1.6, -103, -29, 10).mover(0, -11.6, 15.4)); // eixo da tampa da janela
  return g;
}

function geoJanelaDeEjecao() {
  return extrusaoX([[-9.5, 14.9], [7, 14.9], [7, 15.5], [-9.5, 15.5]], -100, -32);
}

function geoCano() {
  const g = new Geometria();
  g.revolucao([
    [-25, 11.8], [-24, 12.5], [0, 12.5], [0, 9.6], [58, 9.6], [70, 8.6], [300, 8.6], [310, 7.6],
    [386, 7.6], [386, 6.4], [394, 6.4],
  ]);
  // Quebra-chama: corpo oco, com a boca aberta
  g.revolucao([[394, 6.4], [394, 9.4], [397, 11], [427, 11], [434, 9.6], [434, 5]], SEG, { tampas: false });
  g.parede(5, 404, 434, 24, -1);
  return g;
}

function geoBocaDoCano() {
  const g = new Geometria().coroa(0, 5, 404.2, 24, 1); // fundo da boca
  for (const angulo of [-72, -36, 0, 36, 72]) g.unir(rasgo(405, 427, 3.4, 11, angulo)); // rasgos do quebra-chama
  return g;
}

function geoSistemaDeGases() {
  const g = new Geometria();
  g.revolucao([[236, 12.5], [238, 14], [260, 14], [262, 12.5]]); // bloco de gases
  g.unir(bloco(239, 259, 9, 21, -6, 6, 2, 1.2));
  g.unir(new Geometria().cilindro(2.4, -55, 250, 12).mover(0, 17, 0)); // tubo de gases
  return g;
}

function geoGuardaMao() {
  const g = new Geometria();
  g.tubo(24, 21.5, 1, 300, 40);
  g.revolucao([[1, 24], [1, 25.5], [9, 25.5], [11, 24]], 40, { tampas: false }); // anel de fixação
  g.revolucao([[292, 24], [294, 25], [300, 25], [300, 24]], 40, { tampas: false });
  g.unir(trilho(5, 298, 22, 30));
  return g;
}

// Rasgos de fixação de acessórios ao redor do guarda-mão
function geoRasgosDoGuardaMao() {
  const g = new Geometria();
  for (const angulo of [45, 90, 135, 180, 225, 270, 315]) {
    const largura = angulo % 90 === 0 ? 7 : 5;
    for (let x = 22; x + 30 <= 288; x += 38) g.unir(rasgo(x, x + 30, largura, 24, angulo));
  }
  return g;
}

function geoTransportador() {
  const g = new Geometria();
  g.revolucao([
    [-200, 11.5], [-198.5, 13], [-132, 13], [-130, 11.6], [-74, 11.6], [-72, 13], [-47, 13], [-45, 11.5],
  ]);
  g.unir(bloco(-112, -60, 10, 16.5, -4.5, 4.5, 1.2, 0.8)); // chave de gases
  g.unir(new Geometria().tubo(3.7, 2.7, -76, -48, 14).mover(0, 17, 0));
  g.unir(new Geometria().cilindro(3, -3, 3, 12).girarY(Math.PI / 2).girarX(-Math.PI / 2).mover(-66, 13.5, 0)); // pino do came
  return g;
}

function geoFerrolho() {
  const g = new Geometria();
  g.revolucao([[-60, 7], [-58.5, 8], [-20, 8]], 20);
  g.unir(extrusaoX(estrela(8, 10.4, 7.4), -20, -8, 0.5)); // ressaltos de trancamento
  g.unir(bloco(-44, -21, 7, 10.5, -2.5, 2.5, 0.8, 0.5)); // extrator
  return g;
}

function geoAlavancaDeManejo() {
  const g = extrusaoY(retangulo(-205, -115, -6, 6), 18, 21.5, 0.6);
  g.unir(
    extrusaoY(
      suavizarCantos([[-203, 7], [-205, 23], [-212, 24.5], [-218, 20], [-218, -20], [-212, -24.5], [-205, -23], [-203, -7]], 2, 2),
      17.5,
      26,
      1.2,
    ),
  );
  return g;
}

function geoReceptorInferior() {
  const g = new Geometria();
  g.extrusao(
    suavizarCantos(
      [
        [0, -19.5], [0, -33], [-12, -37], [-15, -84], [-80, -78], [-84, -50], [-160, -50],
        [-166, -57], [-196, -57], [-210, -42], [-222, -36], [-222, 17], [-200, 17], [-200, -19.5],
      ],
      [0, 3, 4, 3, 3, 4, 3, 3, 4, 6, 5, 5, 3, 0],
      3,
    ),
    -14,
    14,
    1.6,
  );
  g.extrusao([[-80, -77], [-80, -81], [-148, -85], [-170, -72], [-170, -68], [-147, -81]], -4, 4, 0.8); // guarda-mato
  // Tubo do amortecedor, com a porca-castelo e a placa traseira
  g.revolucao([[-402, 13], [-400.5, 14.5], [-262, 14.5], [-262, 18], [-250, 18], [-250, 16], [-222, 16]]);
  g.extrusao(suavizarCantos(retangulo(-249, -244, -26, 19), 2, 2), -13, 13, 1.5);
  // Lado esquerdo: seletor de tiro (o retém do ferrolho é uma peça à parte)
  g.unir(new Geometria().cilindro(5, -17, -14, 16).girarY(-Math.PI / 2).mover(-172, -34, 0));
  g.unir(bloco(-176, -152, -36.5, -31.5, -17.5, -15.5, 2, 0.6));
  // Lado direito: botão do retém do carregador
  g.unir(bloco(-70, -54, -45, -35, 13.5, 16, 2.5, 0.8));
  return g;
}

// Retém do ferrolho, no lado esquerdo: peça separada para poder ser destacada e clicada
function geoRetemDoFerrolho() {
  const g = bloco(-84, -66, -36, -6, -18.5, -13.5, 3, 1.2);
  g.unir(bloco(-82, -68, -20, -9, -20, -18, 2, 0.6)); // tecla
  return g;
}

function geoPunho() {
  return new Geometria().extrusao(
    suavizarCantos(
      [
        [-164, -57], [-200, -57], [-211, -64], [-222, -92], [-240, -134], [-238, -143],
        [-212, -151], [-205, -145], [-196, -112], [-188, -103], [-180, -84], [-168, -66],
      ],
      3,
      3,
    ),
    -11.5,
    11.5,
    2.5,
  );
}

function geoDetalhesDoInferior() {
  const g = new Geometria();
  for (const lado of [1, -1]) {
    g.unir(discoLateral(EIXO_CAO[0], EIXO_CAO[1], lado * 14.2, 2.6, lado)); // pinos do cão e do gatilho
    g.unir(discoLateral(EIXO_GATILHO[0], EIXO_GATILHO[1], lado * 14.2, 2.6, lado));
  }
  for (const [x, y] of [PINO_DIANTEIRO, PINO_TRASEIRO]) g.unir(discoLateral(x, y, -14.2, 3.4, -1)); // ponta dos pinos de desmontagem
  // Ranhuras do punho, dos dois lados
  for (const lado of [1, -1]) {
    for (let k = 0; k < 6; k++) {
      const y = -84 - k * 9;
      const x = -206 + (y + 84) * 0.42;
      g.extrusao(retangulo(x - 9, x + 9, y - 1.4, y + 1.4), Math.min(lado * 11.3, lado * 11.75), Math.max(lado * 11.3, lado * 11.75));
    }
  }
  return g;
}

// Coronha retrátil: luva sobre o tubo do amortecedor, soleira e haste diagonal
function geoCoronha() {
  const g = extrusaoX(suavizarCantos([[-18, -17], [-18, 17], [19.5, 17], [19.5, -17]], 8, 5), -404, -264, 2);
  g.extrusao(
    suavizarCantos([[-394, 19], [-411, 19], [-416, 12], [-416, -108], [-410, -117], [-396, -117], [-390, -106], [-390, -17]], 3, 2),
    -13,
    13,
    2,
  );
  g.extrusao(suavizarCantos([[-280, -15], [-306, -15], [-393, -96], [-393, -116]], 2, 2), -9, 9, 2);
  g.unir(bloco(-336, -292, -24.5, -17, -6, 6, 2, 1)); // trava de ajuste
  return g;
}

function geoSoleira() {
  const g = new Geometria().extrusao(suavizarCantos([[-415.5, 13], [-420, 10], [-420, -106], [-415.5, -109]], 1.5, 2), -13, 13, 2);
  for (let k = 0; k < 9; k++) g.caixa(-420.5, -420, -98 + k * 12, -93 + k * 12, -10, 10); // frisos de borracha
  return g;
}

function geoCarregador() {
  const tras = [[-76, -86], [-70, -142], [-58, -190]];
  const frente = [[-16, -86], [-8, -140], [4, -185]];
  const entre = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

  const g = new Geometria().extrusao(
    suavizarCantos(
      [[-18, -24], [-76, -24], [-76, -86], [-70, -142], [-56, -200], [6, -194], [-8, -140], [-16, -86]],
      [1, 1, 3, 6, 2, 2, 6, 3],
      3,
    ),
    -11,
    11,
    1.4,
  );
  // Nervuras de reforço nas duas laterais
  for (const [f0, f1] of [[0.14, 0.3], [0.42, 0.58], [0.7, 0.86]]) {
    const nervura = [...tras.map((p, i) => entre(p, frente[i], f0)), ...tras.map((p, i) => entre(p, frente[i], f1)).reverse()];
    g.extrusao(nervura, -11.9, 11.9, 0.7);
  }
  g.extrusao(suavizarCantos([[-59.5, -203.5], [9.5, -197], [8.5, -188.5], [-60.5, -195]], 1.5, 2), -12.6, 12.6, 1.2); // fundo
  return g;
}

// Cão e gatilho são desenhados em relação ao próprio eixo de giro
function geoCao() {
  const g = new Geometria().extrusao(
    suavizarCantos([[-6, -7], [6, -7], [8, 10], [9, 28], [5, 38], [-4, 39], [-7, 31], [-5, 12]], 2.5, 3),
    -3.2,
    3.2,
    0.7,
  );
  g.unir(new Geometria().cilindro(7.5, -4.2, 4.2, 20).girarY(Math.PI / 2)); // cubo do eixo
  return g;
}

function geoGatilho() {
  const g = new Geometria().extrusao(
    suavizarCantos([[-10, 5], [13, 5], [13, -2], [4, -6], [2, -16], [-1, -27], [-7, -28], [-6, -16], [-6, -8], [-10, -4]], 1.6, 3),
    -3.2,
    3.2,
    0.7,
  );
  g.unir(new Geometria().cilindro(5.5, -4.2, 4.2, 18).girarY(Math.PI / 2));
  return g;
}

function geoAmortecedor() {
  return new Geometria().revolucao([[-282, 7], [-280.5, 8.5], [-207, 8.5], [-207, 12], [-201, 12], [-200, 11]], 24);
}

// Mola helicoidal; a origem fica no fundo do tubo, para comprimir por escala
const FUNDO_DO_TUBO = -398;
const COMPRIMENTO_DA_MOLA = 188;
function geoMola() {
  const g = new Geometria();
  const voltas = 16, porVolta = 16, lados = 6, raio = 10.75, fio = 1.5;
  const total = voltas * porVolta;
  let anterior = null;
  for (let i = 0; i <= total; i++) {
    const a = (i / porVolta) * TAU;
    const x = 2 + ((COMPRIMENTO_DA_MOLA - 4) * i) / total;
    const anel = [];
    for (let k = 0; k <= lados; k++) {
      const b = (k / lados) * TAU;
      const n = [Math.sin(b), Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a)];
      anel.push(g.vertice(x + fio * n[0], (raio + fio * Math.cos(b)) * Math.cos(a), (raio + fio * Math.cos(b)) * Math.sin(a), ...n));
    }
    if (anterior) for (let k = 0; k < lados; k++) g.quadrilatero(anterior[k], anterior[k + 1], anel[k + 1], anel[k]);
    anterior = anel;
  }
  return g;
}

// Cartucho desenhado com a base na origem
function geoEstojo() {
  return new Geometria().revolucao(
    [[0, 4.2], [0.5, 4.8], [1.3, 4.8], [1.6, 4.1], [2.6, 4.1], [3.3, 4.8], [37, 4.7], [41.5, 3.3], [45, 3.3]],
    20,
  );
}

function geoProjetil() {
  return new Geometria().revolucao(
    [[43, 2.85], [48, 2.85], [50.5, 2.65], [52.8, 2.2], [54.8, 1.6], [56.4, 0.9], [57.5, 0]],
    20,
    { suave: true },
  );
}

// Pino ao longo de Z, com a cabeça do lado direito
function geoPino() {
  return new Geometria()
    .revolucao([[-14, 2.6], [-13, 3.3], [14, 3.3], [14, 5], [15.4, 5], [16, 4.4]], 16)
    .girarY(-Math.PI / 2);
}

// ---------------------------------------------------------------- acessórios
// Cilindro com o eixo em Y (de y0 a y1) ou em Z (de z0 a z1, que podem ser negativos)
const cilindroY = (raio, y0, y1, seg = 20) => new Geometria().cilindro(raio, y0, y1, seg).girarY(-Math.PI / 2).girarX(-Math.PI / 2);
const cilindroZ = (raio, z0, z1, seg = 20) =>
  z0 >= 0 ? new Geometria().cilindro(raio, z0, z1, seg).girarY(-Math.PI / 2) : new Geometria().cilindro(raio, -z1, -z0, seg).girarY(Math.PI / 2);

// Luneta LPVO (baixa ampliação variável, 1-6x) em suporte avançado sobre o trilho do receptor
const ALTURA_DA_LUNETA = 68;
function geoLPVO() {
  const g = new Geometria();
  g.revolucao(
    [
      [-215, 19.5], [-215, 21], [-213, 22.5], [-154, 22.5], [-152, 21.5], [-137, 21.5], [-128, 15],
      [20, 15], [32, 17.5], [53, 17.5], [55, 16.8], [55, 15.5],
    ],
    SEG,
    { tampas: false },
  );
  g.parede(19.5, -215, -209, SEG, -1); // ocular
  g.parede(15.5, 49, 55, SEG, -1); // objetiva
  g.revolucao([[-151, 21.5], [-150, 23.2], [-139, 23.2], [-138, 21.5]], SEG, { tampas: false }); // anel de ampliação
  g.unir(bloco(-149, -141, 21, 31, -3, 3, 1.5, 1)); // alavanca do anel
  g.unir(bloco(-75, -45, -17.5, 17.5, -17.5, 17.5, 5, 3)); // corpo das torres
  g.unir(cilindroY(9.5, 15, 31).mover(-60, 0, 0)); // torre de elevação
  g.unir(cilindroZ(9.5, 15, 29).mover(-60, 0, 0)); // torre de deriva
  g.unir(cilindroZ(8.5, -27, -15).mover(-60, 0, 0)); // iluminação do retículo
  g.mover(0, ALTURA_DA_LUNETA, 0);

  // Suporte: base presa ao trilho, duas colunas e dois anéis
  g.unir(bloco(-114, -2, 29, 38, -12, 12, 2, 1.5));
  for (const x of [-108, -22]) {
    g.unir(bloco(x, x + 16, 37, ALTURA_DA_LUNETA - 13, -9, 9, 1.5, 1));
    g.unir(new Geometria().tubo(19, 15, x, x + 16, 28).mover(0, ALTURA_DA_LUNETA, 0));
    g.unir(cilindroZ(3.2, 12, 15.5, 12).mover(x + 8, 33.5, 0)); // porca de aperto
  }
  return g;
}

function geoLentesDaLuneta() {
  return new Geometria().coroa(0, 19.5, -209, 28, -1).coroa(0, 15.5, 49, 28, 1).mover(0, ALTURA_DA_LUNETA, 0);
}

// NGAL: módulo de mira laser sobre o trilho, na frente do guarda-mão
const EMISSORES_DO_NGAL = [[47, -15, 6.5], [47, 7, 4.8], [37.5, -3.5, 2.6]]; // [y, z, raio]
function geoNGAL() {
  const g = extrusaoX(suavizarCantos([[30.5, -30], [30.5, 22], [62, 22], [62, -30]], 5, 4), 205, 288, 2);
  g.unir(bloco(210, 283, 24, 31.5, -13, 13, 1.5, 1)); // garra do trilho
  g.unir(cilindroZ(4, 13, 17, 12).mover(232, 27.5, 0));
  g.unir(cilindroZ(4, 13, 17, 12).mover(262, 27.5, 0));
  g.unir(cilindroY(4.2, 62, 66, 14).mover(222, 0, -19)); // ajustes de elevação e deriva
  g.unir(cilindroY(4.2, 62, 66, 14).mover(222, 0, 10));
  for (const [y, z, raio] of EMISSORES_DO_NGAL) g.unir(new Geometria().tubo(raio + 2, raio, 287, 291, 20).mover(0, y, z));
  return g;
}

function geoDetalhesDoNGAL() {
  const g = bloco(244, 270, 61.5, 64.5, -14, 6, 1.2, 0.8); // botão de acionamento
  for (const [y, z, raio] of EMISSORES_DO_NGAL) g.unir(new Geometria().coroa(0, raio, 288.4, 20, 1).mover(0, y, z));
  return g;
}

// Lanterna tática na lateral direita, presa a um rasgo do guarda-mão
const EIXO_DA_LANTERNA = 43; // distância do eixo do cano, em Z
function geoLanterna() {
  const g = new Geometria();
  g.revolucao(
    [
      [166, 7.5], [168, 9.5], [178, 9.5], [178, 10.5], [262, 10.5], [267, 14], [296, 14], [298, 13.2], [298, 11.5],
    ],
    28,
  );
  g.parede(11.5, 293, 298, 28, -1);
  for (let x = 184; x < 258; x += 9) g.revolucao([[x, 10.5], [x + 0.8, 11.3], [x + 3.4, 11.3], [x + 4.2, 10.5]], 28, { tampas: false }); // frisos
  g.unir(new Geometria().tubo(13.5, 10.5, 210, 240, 24)); // abraçadeira
  g.mover(0, 0, EIXO_DA_LANTERNA);
  g.unir(bloco(206, 244, -8, 8, 23.2, EIXO_DA_LANTERNA - 11, 2, 1.5)); // suporte no rasgo
  return g;
}

function geoFarolDaLanterna() {
  return new Geometria().coroa(0, 11.5, 293, 24, 1).mover(0, 0, EIXO_DA_LANTERNA);
}

function geoBotaoDaLanterna() {
  return new Geometria().cilindro(5.5, 163.5, 166.2, 16).mover(0, 0, EIXO_DA_LANTERNA);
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

function material(nome, cor, metalico, rugosidade, emissivo) {
  gltf.materials.push({
    name: nome,
    pbrMetallicRoughness: { baseColorFactor: [...cor, 1], metallicFactor: metalico, roughnessFactor: rugosidade },
    ...(emissivo ? { emissiveFactor: emissivo } : {}),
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
const matAcessorio = material('AcessorioPreto', [0.085, 0.085, 0.095], 0.55, 0.48);
const matAcessorioAreia = material('AcessorioAreia', [0.43, 0.36, 0.26], 0.1, 0.7);
const matLente = material('Lente', [0.04, 0.08, 0.15], 0.9, 0.08);
const matFarol = material('Farol', [0.95, 0.93, 0.85], 0, 0.2, [0.55, 0.52, 0.42]);

// ---------------------------------------------------------------- hierarquia de peças
// Conjunto inferior (fica parado)
no('ReceptorInferior', {
  partes: [[geoReceptorInferior(), matInferior], [geoPunho(), matPolimero], [geoDetalhesDoInferior(), matEscuro]],
});
no('RetemFerrolho', { partes: [[geoRetemDoFerrolho(), matPino]] });
no('Coronha', { partes: [[geoCoronha(), matPolimero], [geoSoleira(), matEscuro]] });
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
no('GuardaMao', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoGuardaMao(), matPolimero], [geoRasgosDoGuardaMao(), matEscuro]] });
// Acessórios: acompanham o conjunto superior
no('LPVO', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoLPVO(), matAcessorio], [geoLentesDaLuneta(), matLente]] });
no('NGAL', {
  pai: noSuperior,
  translacao: DE_VOLTA,
  partes: [[geoNGAL(), matAcessorioAreia], [geoDetalhesDoNGAL(), matLente]],
});
no('Lanterna', {
  pai: noSuperior,
  translacao: DE_VOLTA,
  partes: [[geoLanterna(), matAcessorio], [geoFarolDaLanterna(), matFarol], [geoBotaoDaLanterna(), matEscuro]],
});
const noAlavanca = no('AlavancaManejo', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoAlavancaDeManejo(), matAlavanca]] });
const noTransportador = no('ConjuntoFerrolho', { pai: noSuperior, translacao: DE_VOLTA, partes: [[geoTransportador(), matTransportador]] });
const noFerrolho = no('Ferrolho', { pai: noTransportador, partes: [[geoFerrolho(), matFerrolho]] });

// ---------------------------------------------------------------- linha do tempo
// Uma única animação, "Sequencia". Cada passo do roteiro toca um trecho dela.
//   Montagem:        0 a 2,5 ferrolho e alavanca | 2,5 a 5 encaixe dianteiro | 5 a 7,5 fechamento
//   Funcionamento:   8 a 10 carregador | 10 a 13,5 alimentação | 13,5 a 15,5 disparo
//                    15,5 a 18 extração e ejeção | 18 a 19,5 retorno
//   Recarga:         20 a 24,2. Começa com o ferrolho preso atrás (carregador vazio): o
//                    carregador cai, entra outro e o retém solta o ferrolho. Entre 19,9 e 20
//                    as peças saltam para essa pose; esse intervalo nunca é tocado.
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
  [19.9, 0], [20, -CURSO, 'linear'], // recarga: ferrolho preso atrás pelo retém
  [23.2, -CURSO], [23.6, 0], // retém acionado: o ferrolho avança e alimenta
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
  [19.9, 0], [20, 1, 'linear'], [23.45, 1], [23.6, 0],
]);
animarTranslacao(noFerrolho, Curva.de([...destrancado.tempos()].sort((a, b) => a - b), (t) => 8 * destrancado.valor(t)));
animarGiro(noFerrolho, X, Curva.de([...destrancado.tempos()].sort((a, b) => a - b), (t) => 22.5 * destrancado.valor(t)));
const faceDoFerrolho = (t) => -8 + recuo.valor(t) + 8 * destrancado.valor(t);

// --- mecanismo de disparo: o cão fica armado (deitado para trás) e cai ao acionar o gatilho
animarGiro(noCao, Z, new Curva([[14, 95], [14.12, 0, 'linear'], [15.8, 0], [16.15, 95]]));
animarGiro(noGatilho, Z, new Curva([[13.6, 0], [13.95, -12], [18.2, -12], [18.6, 0], [19.9, 0], [20, -12, 'linear'], [20.4, 0]]));

// --- carregador e munição
// Na recarga, o carregador vazio cai e some; outro aparece embaixo e sobe até travar
const carregadorFora = new Curva([[8.2, -80], [9.6, 0], [20.3, 0], [20.9, -110], [21.5, -110], [22.6, 0]]);
const escalaDoCarregador = new Curva([[20.7, 1], [20.95, 0.001], [21.45, 0.001], [21.7, 1]]);
animarTranslacao(noCarregador, 0, carregadorFora);
animarEscala(noCarregador, escalaDoCarregador, escalaDoCarregador, escalaDoCarregador);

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
  if (t < 19.95) return { x: -8, y: 0, inclinacao: 0 };
  // Recarga: some com o carregador vazio, volta no carregador novo e é alimentado pelo ferrolho
  if (t < 23.2) return { x: -70, y: -19 + carregadorFora.valor(t), inclinacao: 4 };
  if (t < 23.6) return alimentacao(t, -19);
  return { x: -8, y: 0, inclinacao: 0 };
}
{
  const escala = Curva.de(temposDaMunicao, (t) => (t < 19.95 ? 1 : t < 21.45 ? 0.001 : escalaDoCarregador.valor(t)));
  animarEscala(noCartucho2, escala, escala, escala);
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
