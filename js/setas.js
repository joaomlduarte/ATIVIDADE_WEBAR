// Setas direcionais em 3D. Cada seta devolve um objeto com
// userData.atualizar(tempo), chamado a cada quadro para animá-la.

import * as THREE from 'three';

const EIXO_Y = new THREE.Vector3(0, 1, 0);
const EIXO_Z = new THREE.Vector3(0, 0, 1);

function materialDeSeta(cor) {
  return new THREE.MeshStandardMaterial({
    color: cor,
    emissive: cor,
    emissiveIntensity: 0.55,
    roughness: 0.45,
    metalness: 0,
    transparent: true,
  });
}

// Seta reta de um ponto a outro. Ela avança no sentido indicado e some aos poucos,
// em laço, para deixar claro para onde a peça deve ir.
export function criarSetaReta({ de, para, cor = 0xffb300, espessura = 0.022 }) {
  const inicio = new THREE.Vector3(...de);
  const direcao = new THREE.Vector3(...para).sub(inicio);
  const comprimento = direcao.length();
  if (!(comprimento > 1e-6)) {
    console.warn('Roteiro: seta reta com "de" e "para" no mesmo ponto; ela não será desenhada.');
    return new THREE.Group();
  }
  direcao.normalize();

  const cabeca = Math.min(comprimento * 0.45, espessura * 5);
  const material = materialDeSeta(cor);

  const haste = new THREE.Mesh(new THREE.CylinderGeometry(espessura, espessura, comprimento - cabeca, 16), material);
  haste.position.y = (comprimento - cabeca) / 2;
  const ponta = new THREE.Mesh(new THREE.ConeGeometry(espessura * 2.7, cabeca, 20), material);
  ponta.position.y = comprimento - cabeca / 2;

  const seta = new THREE.Group();
  seta.add(haste, ponta);
  seta.quaternion.setFromUnitVectors(EIXO_Y, direcao);
  seta.position.copy(inicio);

  seta.userData.atualizar = (tempo) => {
    const fase = (tempo * 0.85) % 1;
    seta.position.copy(inicio).addScaledVector(direcao, (fase - 0.5) * comprimento * 0.4);
    material.opacity = 0.2 + 0.8 * Math.sin(Math.PI * fase);
  };
  return seta;
}

// Seta curva em torno de um eixo (sentido de giro, por exemplo o aperto de uma porca).
// "sentido" vale para quem olha a partir da ponta positiva do eixo.
export function criarSetaCurva({
  centro,
  eixo = [1, 0, 0],
  raio = 0.25,
  arco = 250,
  sentido = 'horario',
  cor = 0xffb300,
  espessura = 0.018,
}) {
  const material = materialDeSeta(cor);
  const arcoRad = THREE.MathUtils.degToRad(arco);

  // O toro nasce no plano XY, em sentido anti-horário para quem olha de +Z
  const anel = new THREE.Mesh(new THREE.TorusGeometry(raio, espessura, 12, 48, arcoRad), material);
  const ponta = new THREE.Mesh(new THREE.ConeGeometry(espessura * 2.7, espessura * 6.5, 20), material);
  ponta.position.set(raio * Math.cos(arcoRad), raio * Math.sin(arcoRad), 0);
  ponta.rotation.z = arcoRad;

  const giro = new THREE.Group();
  giro.add(anel, ponta);

  // Para o sentido horário, o conjunto é virado de costas
  const face = new THREE.Group();
  face.add(giro);
  if (sentido === 'horario') face.rotation.y = Math.PI;

  const seta = new THREE.Group();
  seta.add(face);
  seta.quaternion.setFromUnitVectors(EIXO_Z, new THREE.Vector3(...eixo).normalize());
  seta.position.set(...centro);

  seta.userData.atualizar = (tempo) => {
    giro.rotation.z = tempo * 1.6;
    material.opacity = 0.75 + 0.25 * Math.sin(tempo * 4);
  };
  return seta;
}
