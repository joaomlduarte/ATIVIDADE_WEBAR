# ATIVIDADE_WEBAR

Guia didático em **realidade aumentada no navegador (WebAR)**, feito com HTML, JavaScript e Three.js.
A pessoa aponta a câmera do celular para um marcador e vê, sobre ele, um modelo 3D do fuzil AR-15 com
as setas de movimento, a animação de cada passo e os alertas de segurança. Nada precisa ser instalado.

**Área escolhida:** educação, instrução técnica. O guia tem dois capítulos:

- **Montagem:** os conjuntos principais, o ferrolho e a alavanca de manejo no receptor superior, o encaixe pelo pino dianteiro e o fechamento pelo pino traseiro.
- **Funcionamento:** o ciclo de disparo com o mecanismo em vista em corte, da alimentação ao retorno do ferrolho, passando pela tomada de gases, extração e ejeção. O último passo mostra tudo em sequência contínua: o carregador entra e os disparos se repetem.

> Conteúdo educativo sobre mecânica, em modelo esquemático. O manuseio de armas de fogo é restrito por lei
> a pessoas autorizadas e treinadas. Este guia não substitui o manual do fabricante nem a instrução presencial.

## Como a atividade foi atendida

| Requisito | Onde está |
| --- | --- |
| Aplicação web com WebAR, acessível por navegador | `index.html` + rastreamento de marcador com AR.js (`js/ar-marcador.js`) |
| Modelo 3D otimizado `.glb` | `assets/modelos/ar15.glb`: 1.012 KB, 25.654 triângulos, sem texturas, com luneta LPVO, módulo laser NGAL e lanterna lateral |
| Setas direcionais | `js/setas.js`: setas retas e curvas, animadas |
| Animações de montagem | Animação `Sequencia` dentro do `.glb`, tocada por trechos em `js/conteudo.js` |
| Alertas visuais | `js/alertas.js` (ícones e etiquetas 3D sobre o modelo) e faixas coloridas na tela (`js/hud.js`) |
| Three.js, HTML e JS, sem instalação | Bibliotecas carregadas por CDN, sem etapa de build |

## Como usar

1. Abra a aplicação no navegador do celular (Chrome no Android, Safari no iPhone).
2. Abra `marcador.html` em outra tela ou imprima o marcador.
3. Toque em **Iniciar com a câmera**, permita o uso da câmera e aponte para o marcador.
4. Se o marcador estiver em pé, em outra tela ou na parede, toque em **Na mesa** para trocar para **Na parede**. O modelo fica de lado para quem olha.
5. Siga os passos com **Anterior**, **Repetir** e **Próximo**.

Sem câmera, use **Ver em 3D, sem câmera**: o mesmo guia aparece sobre uma bancada virtual que pode ser girada e aproximada com o dedo ou o mouse.

A câmera só funciona em endereço seguro (`https`) ou em `localhost`. Por isso, para testar no celular, publique o site (veja abaixo).

## Como rodar no computador

É preciso um servidor local, porque os módulos JavaScript e o modelo não carregam abrindo o arquivo direto do disco.

```
node ferramentas/servidor.mjs
```

Depois abra `http://localhost:5500`. Também serve a extensão Live Server do VS Code ou qualquer outro servidor de arquivos estáticos.

Endereços úteis para demonstração:

| Endereço | O que faz |
| --- | --- |
| `?modo=3d` | Abre direto no modo 3D |
| `?modo=ra` | Abre direto no modo com câmera |
| `?modo=3d&passo=8` | Abre em um passo específico |
| `?modo=ra&marcador=parede` | Modo com câmera já ajustado para o marcador em pé |
| `?modo=ra&fonte=imagem` | Modo RA com uma foto de exemplo do projeto AR.js no lugar da câmera, para mostrar o rastreamento em um computador sem câmera |

## Como publicar (GitHub Pages)

1. No repositório, abra **Settings > Pages**.
2. Em **Source**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Depois de alguns minutos o site fica em `https://joaomlduarte.github.io/ATIVIDADE_WEBAR/`.

## Como adaptar

Quase tudo se muda em um único arquivo, `js/roteiro.js`:

- `modelo.arquivo`: caminho do `.glb`. Um modelo exportado do Blender funciona, desde que tenha as peças nomeadas e uma animação.
- `modelo.corte`: peças que ficam translúcidas nos passos em vista em corte.
- `passos`: capítulo, título, descrição, trecho da animação (`animacao: { inicio, fim }` em segundos), peças em destaque, setas, alertas e etiquetas de cada passo.

As coordenadas da cena têm a origem no centro do marcador, o eixo Y para cima e 1 unidade igual à largura do marcador. O roteiro traz a função `p(x, y, z)`, que converte milímetros do fuzil para essas coordenadas.

O modelo é gerado por código, com formas simples e proporções aproximadas. Para alterar medidas, cores ou a linha do tempo da animação, edite `ferramentas/gerar-modelo.mjs` e rode:

```
node ferramentas/gerar-modelo.mjs
```

## Estrutura

```
index.html                  página, tela inicial e interface
marcador.html               marcador Hiro para imprimir ou abrir em outra tela
css/estilo.css              aparência da interface
js/app.js                   cena Three.js e os dois modos (RA e 3D)
js/ar-marcador.js           câmera e rastreamento do marcador (AR.js)
js/conteudo.js              modelo, animação por passo, destaque e vista em corte
js/setas.js                 setas direcionais
js/alertas.js               ícones de alerta, rótulos e etiquetas de peças em 3D
js/hud.js                   painel de passos, alertas e avisos em HTML
js/roteiro.js               conteúdo do guia: passos, textos, setas e alertas
assets/modelos/             modelo 3D .glb
ferramentas/                gerador do modelo e servidor local
```

## Tecnologias

- [Three.js](https://threejs.org/) 0.170: cena 3D, carregamento do `.glb`, animação e iluminação.
- [AR.js](https://github.com/AR-js-org/AR.js) 3.4.8: rastreamento do marcador pela câmera. O marcador Hiro e os dados de calibração vêm do próprio projeto AR.js, por CDN.
- HTML, CSS e JavaScript puro, em módulos ES. Sem framework e sem build.

## Limites conhecidos

- O modelo é esquemático: serve para entender os conjuntos e o ciclo de funcionamento, não é um desenho técnico nem traz medidas reais.
- A montagem mostrada é a dos conjuntos principais. Etapas de armeiro, como a montagem do cano ou do mecanismo de disparo, ficaram de fora.
- O modo com câmera depende de um marcador impresso ou em tela. Luz fraca, reflexo ou marcador cortado atrapalham a detecção.
- As bibliotecas vêm de CDN, então a primeira abertura precisa de internet.
