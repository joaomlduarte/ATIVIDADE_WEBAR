// Servidor local mínimo para desenvolver a aplicação, sem instalar nada além do Node.
//
// Uso: node ferramentas/servidor.mjs [porta]
//
// Os módulos JavaScript e o modelo .glb não carregam abrindo o index.html direto
// do disco (file://): o navegador exige um servidor. Em localhost a câmera funciona
// sem https; em outros aparelhos da rede, use a versão publicada (GitHub Pages).

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORTA = Number(process.argv[2] ?? process.env.PORT ?? 5500);

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.patt': 'text/plain; charset=utf-8',
  '.dat': 'application/octet-stream',
};

createServer(async (pedido, resposta) => {
  try {
    const caminhoUrl = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
    let arquivo = normalize(join(RAIZ, caminhoUrl));
    if (arquivo !== RAIZ && !arquivo.startsWith(RAIZ + sep)) throw new Error('fora da pasta do projeto');
    if ((await stat(arquivo)).isDirectory()) arquivo = join(arquivo, 'index.html');

    const conteudo = await readFile(arquivo);
    resposta.writeHead(200, {
      'Content-Type': TIPOS[extname(arquivo).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    resposta.end(conteudo);
  } catch {
    resposta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    resposta.end('Arquivo não encontrado');
  }
}).listen(PORTA, '127.0.0.1', () => { // só este computador: não expõe a pasta na rede
  console.log(`Guia RA disponível em http://localhost:${PORTA}`);
});
