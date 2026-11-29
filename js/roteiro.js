// Roteiro da experiência de RA. É AQUI que a equipe adapta a aplicação:
// troque o modelo, os textos, as setas e os alertas sem mexer no resto do código.
//
// Este roteiro é didático: mostra a montagem dos conjuntos principais e o ciclo
// de funcionamento de um fuzil AR-15 em um modelo esquemático. Não substitui o
// manual do fabricante nem a instrução presencial com profissional habilitado.

// O modelo .glb é desenhado em milímetros do fuzil (eixo X ao longo do cano, boca
// em +X; Y para cima; Z para o lado direito; origem no eixo do cano, na frente do
// receptor superior). p(x, y, z) converte um ponto do fuzil para as coordenadas da
// cena, em que 1 unidade é a largura do marcador e a origem é o centro dele.
const ESCALA = 0.0021;
const ALTURA_CANO = 300;
const p = (x, y, z = 0) => [x * ESCALA, (ALTURA_CANO + y) * ESCALA, z * ESCALA];

const VERMELHO = 0xff3b30;
const AMARELO = 0xffb300;
const VERDE = 0x34c759;
const AZUL = 0x4aa3ff;

export const roteiro = {
  titulo: 'Montagem e funcionamento do AR-15',
  area: 'Educação · Instrução técnica',
  resumo:
    'Guia em realidade aumentada, direto no navegador. Aponte a câmera para o marcador e acompanhe a ' +
    'montagem dos conjuntos principais e o ciclo de funcionamento, com o mecanismo em vista em corte.',
  aviso:
    'Conteúdo educativo sobre mecânica. O manuseio de armas de fogo é restrito por lei a pessoas autorizadas e treinadas.',

  // Avanço automático dos passos. Um passo pode ter "duracao" própria, em segundos.
  automatico: { ativo: true, segundosPorPasso: 10 },

  modelo: {
    arquivo: 'assets/modelos/ar15.glb',
    clipe: 'Sequencia', // nome da animação dentro do .glb
    escala: 1,
    posicao: [0, 0, 0],
    rotacaoY: 0, // graus
    naoDestacar: ['Escuro'], // materiais do .glb que nunca piscam
    // Peças que ficam translúcidas nos passos com "corte: true", para mostrar o mecanismo
    corte: ['ReceptorSuperior', 'ReceptorInferior', 'GuardaMao', 'Cano', 'Carregador', 'Coronha', 'LPVO', 'NGAL', 'Lanterna'],
    // Enquadramento inicial do modo 3D: ponto observado e espaço que precisa caber na tela
    enquadramento: { alvo: [0, 0.58, 0], largura: 2.1, altura: 2 },
    // Vista em primeira pessoa do modo 3D: a câmera fica atrás e acima da coronha, do
    // lado esquerdo, olhando ao longo do cano, como quem empunha a arma. "campo" em graus.
    primeiraPessoa: { camera: p(-570, 165, -75), alvo: p(300, -150, 45), campo: 55 },
  },

  // Cada passo usa OU "animacao" (trecho do clipe, em segundos, repetido em laço)
  // OU "tempo" (pose parada do clipe). "animacao" também aceita a forma contínua
  // { abertura: [[inicio, fim], ...], ciclo: [[inicio, fim], ...], velocidade }.
  //   capitulo:  nome do grupo de passos, mostrado no painel
  //   corte:     true para deixar a carcaça translúcida
  //   destaques: nomes das peças do .glb que piscam no passo
  //   setas:     { tipo: 'reta', de, para }  ou  { tipo: 'curva', centro, eixo, raio, sentido }
  //   alertas:   { nivel: 'perigo' | 'atencao' | 'info' | 'ok', texto, posicao? }
  //   etiquetas: { texto, posicao, alvo? }   nome de uma peça, com linha até ela
  //   rotulos:   { texto, posicao }          número ou texto curto em um círculo
  passos: [
    // ------------------------------------------------------------ montagem
    {
      capitulo: 'Montagem',
      titulo: 'Segurança e conjuntos principais',
      descricao:
        'Antes de qualquer manuseio, confirme que a arma está sem carregador e com a câmara vazia. Depois, reconheça os conjuntos que serão montados.',
      tempo: 0,
      etiquetas: [
        { texto: 'Conjunto superior', posicao: p(215, 232), alvo: p(215, 182) },
        { texto: 'Ferrolho e alavanca de manejo', posicao: p(-345, 92), alvo: p(-345, 136) },
        { texto: 'Conjunto inferior', posicao: p(-395, -185), alvo: p(-350, -67) },
        { texto: 'Carregador', posicao: p(130, -215), alvo: p(4, -215) },
      ],
      alertas: [
        {
          nivel: 'perigo',
          texto: 'Trate toda arma como carregada. Só inicie com o carregador removido e a câmara conferida com os olhos.',
          posicao: p(-95, 55),
        },
        { nivel: 'atencao', texto: 'Mantenha o cano sempre em direção segura e o dedo fora do gatilho.' },
      ],
    },
    {
      capitulo: 'Montagem',
      titulo: 'Ferrolho e alavanca de manejo',
      descricao:
        'Encaixe a alavanca de manejo no trilho interno do receptor superior e, em seguida, deslize o conjunto do ferrolho por trás até o fim.',
      animacao: { inicio: 0, fim: 2.5 },
      destaques: ['ConjuntoFerrolho', 'AlavancaManejo'],
      setas: [{ tipo: 'reta', de: p(-430, 105), para: p(-250, 105), cor: AMARELO }],
      alertas: [
        {
          nivel: 'info',
          texto: 'O ferrolho entra destrancado, ou seja, puxado para a frente dentro do transportador.',
          posicao: p(-255, 150, 70),
        },
      ],
    },
    {
      capitulo: 'Montagem',
      titulo: 'Encaixe do conjunto superior',
      descricao:
        'Alinhe o olhal dianteiro do receptor superior com o furo do receptor inferior e empurre o pino dianteiro até travar.',
      animacao: { inicio: 2.5, fim: 5 },
      destaques: ['PinoDianteiro'],
      setas: [
        { tipo: 'reta', de: p(40, 215, 75), para: p(40, 75, 75), cor: AMARELO },
        { tipo: 'reta', de: p(-14, -26, 190), para: p(-14, -26, 100), cor: AZUL, espessura: 0.014 },
      ],
      etiquetas: [{ texto: 'Pino dianteiro', posicao: p(60, -95, 120), alvo: p(-14, -26, 86) }],
      alertas: [
        {
          nivel: 'atencao',
          texto: 'Não force o pino: se ele não entra livre, o olhal está desalinhado.',
        },
      ],
    },
    {
      capitulo: 'Montagem',
      titulo: 'Fechamento e pino traseiro',
      descricao:
        'Gire o conjunto superior para baixo, em torno do pino dianteiro, até fechar sobre o receptor inferior. Empurre o pino traseiro até travar.',
      animacao: { inicio: 5, fim: 7.5 },
      destaques: ['PinoTraseiro'],
      setas: [
        { tipo: 'reta', de: p(-190, 205, 70), para: p(-190, 85, 70), cor: AMARELO },
        { tipo: 'reta', de: p(-184, -26, 190), para: p(-184, -26, 100), cor: AZUL, espessura: 0.014 },
      ],
      etiquetas: [{ texto: 'Pino traseiro', posicao: p(-290, -95, 120), alvo: p(-184, -26, 86) }],
      alertas: [
        {
          nivel: 'atencao',
          texto: 'Risco de beliscar: mantenha os dedos fora do vão entre os dois receptores ao fechar.',
          posicao: p(-200, 20, 60),
        },
      ],
    },
    {
      capitulo: 'Montagem',
      titulo: 'Conferência da montagem',
      descricao:
        'Com a arma descarregada, puxe e solte a alavanca de manejo para conferir o curso do ferrolho, e verifique se os dois pinos estão totalmente travados.',
      tempo: 8,
      setas: [{ tipo: 'reta', de: p(-240, 140), para: p(-240, 45), cor: VERDE }],
      etiquetas: [
        { texto: 'Alavanca de manejo', posicao: p(-320, 150), alvo: p(-212, 28) },
        { texto: 'Janela de ejeção', posicao: p(-20, 150, 60), alvo: p(-65, 0, 20) },
      ],
      alertas: [{ nivel: 'ok', texto: 'Montagem concluída. O carregador continua fora da arma.' }],
    },

    // ------------------------------------------------------------ funcionamento
    {
      capitulo: 'Funcionamento',
      titulo: 'Municiar: carregador no alojamento',
      descricao:
        'O carregador entra por baixo até travar no retém. A mola do carregador mantém o primeiro cartucho encostado no caminho do ferrolho.',
      animacao: { inicio: 8, fim: 10 },
      corte: true,
      destaques: ['Carregador'],
      setas: [{ tipo: 'reta', de: p(-35, -270, 75), para: p(-35, -150, 75), cor: AMARELO }],
      alertas: [
        {
          nivel: 'perigo',
          texto: 'A partir daqui a arma está municiada: cano em direção segura e dedo fora do gatilho.',
          posicao: p(-60, 95),
        },
      ],
    },
    {
      capitulo: 'Funcionamento',
      titulo: 'Alimentação e trancamento',
      descricao:
        'Ao puxar e soltar a alavanca de manejo, a mola recuperadora lança o ferrolho para a frente. Ele empurra o cartucho para a câmara e gira, trancando no cano.',
      animacao: { inicio: 10, fim: 13.5 },
      corte: true,
      destaques: ['ConjuntoFerrolho', 'Estojo', 'Projetil'],
      setas: [{ tipo: 'reta', de: p(-225, 80), para: p(-345, 80), cor: AMARELO }],
      etiquetas: [
        { texto: 'Câmara', posicao: p(70, 120), alvo: p(15, 0) },
        { texto: 'Mola recuperadora', posicao: p(-330, -150), alvo: p(-330, -6) },
      ],
      alertas: [
        {
          nivel: 'info',
          texto: 'Trancado: os ressaltos do ferrolho ficam presos atrás dos ressaltos da extensão do cano.',
        },
      ],
    },
    {
      capitulo: 'Funcionamento',
      titulo: 'Disparo e tomada de gases',
      descricao:
        'O gatilho libera o cão, que bate no percussor e deflagra o cartucho. Quando o projétil passa pelo orifício do cano, parte dos gases volta pelo tubo de gases.',
      animacao: { inicio: 13.5, fim: 15.5 },
      corte: true,
      destaques: ['Gatilho', 'Cao', 'TuboGases'],
      setas: [
        { tipo: 'reta', de: p(110, -60), para: p(400, -60), cor: AMARELO },
        { tipo: 'reta', de: p(245, 62), para: p(-40, 62), cor: VERMELHO, espessura: 0.014 },
      ],
      etiquetas: [
        { texto: 'Projétil', posicao: p(255, -115), alvo: p(255, -60) },
        { texto: 'Gases', posicao: p(100, 125), alvo: p(100, 64) },
        { texto: 'Cão', posicao: p(-60, -150), alvo: p(-118, -36) },
      ],
      alertas: [
        {
          nivel: 'atencao',
          texto: 'Gases em alta pressão e temperatura: o cano e o bloco de gases esquentam muito.',
          posicao: p(249, 110),
        },
      ],
    },
    {
      capitulo: 'Funcionamento',
      titulo: 'Destrancamento, extração e ejeção',
      descricao:
        'Os gases empurram o transportador para trás. O ferrolho gira e destranca, puxa o estojo vazio da câmara e o lança pela janela de ejeção. O cão é armado de novo.',
      animacao: { inicio: 15.5, fim: 18 },
      corte: true,
      destaques: ['ConjuntoFerrolho', 'Estojo'],
      setas: [
        { tipo: 'reta', de: p(-60, 80), para: p(-260, 80), cor: AMARELO },
        { tipo: 'reta', de: p(-75, 15, 45), para: p(-100, 55, 200), cor: VERMELHO, espessura: 0.014 },
      ],
      etiquetas: [{ texto: 'Estojo vazio', posicao: p(-20, 130, 190), alvo: p(-95, 50, 185) }],
      alertas: [
        {
          nivel: 'atencao',
          texto: 'O estojo sai quente e com força pelo lado direito. Ninguém deve ficar ao lado da janela de ejeção.',
        },
      ],
    },
    {
      capitulo: 'Funcionamento',
      titulo: 'Retorno e novo ciclo',
      descricao:
        'A mola recuperadora, comprimida no recuo, empurra o conjunto do ferrolho para a frente, alimentando o próximo cartucho. O gatilho precisa ser solto para um novo disparo.',
      animacao: { inicio: 18, fim: 19.5 },
      corte: true,
      destaques: ['MolaRecuperadora', 'Amortecedor', 'Cartucho2'],
      setas: [{ tipo: 'reta', de: p(-345, 80), para: p(-120, 80), cor: VERDE }],
      etiquetas: [{ texto: 'Amortecedor e mola', posicao: p(-330, -150), alvo: p(-300, -6) }],
      alertas: [
        {
          nivel: 'info',
          texto: 'Funcionamento semiautomático: um disparo a cada acionamento do gatilho, enquanto houver munição.',
        },
      ],
    },
    {
      capitulo: 'Funcionamento',
      titulo: 'Ciclo completo em sequência',
      duracao: 26, // tempo para os 10 disparos, a recarga e a volta a atirar
      descricao:
        'Tudo junto, sem pausas: o carregador entra, a alavanca de manejo alimenta o primeiro cartucho e os disparos se repetem. Depois de 10 disparos o carregador esvazia e o ferrolho fica preso atrás: o carregador vazio sai, entra outro e o retém do ferrolho é acionado para voltar a atirar.',
      // Animação contínua: "abertura" toca uma vez (municiar e alimentar) e "ciclo" se repete
      // (disparo, recuo com ejeção, retorno). Os trechos pulam os tempos mortos do clipe.
      // Depois de "disparos" tiros, o último termina com o ferrolho preso atrás e entra a
      // "recarga" (o terceiro número do trecho a deixa mais lenta que os disparos).
      animacao: {
        abertura: [[8.1, 9.7], [10, 12.5]],
        ciclo: [[13.55, 14.5], [15.6, 16.95], [18.2, 19]],
        velocidade: 1.8,
        disparos: 10,
        ultimoDisparo: [[13.55, 14.5], [15.6, 16.95]],
        recarga: [[20, 24.2, 1.6]],
      },
      corte: true,
      destaques: ['ConjuntoFerrolho', 'Gatilho', 'Cao'],
      etiquetas: [
        { texto: 'Estojos ejetados', posicao: p(-20, 150, 190), alvo: p(-95, 50, 185) },
        { texto: 'Retém do ferrolho', posicao: p(-10, -120, -110), alvo: p(-75, -21, -17) },
      ],
      alertas: [
        {
          nivel: 'info',
          texto: 'Cada disparo exige soltar e acionar o gatilho de novo. Use "Repetir" para ver o carregador entrar outra vez.',
        },
      ],
    },
    {
      capitulo: 'Interativo',
      titulo: 'Agora é com você',
      descricao: 'Clique nas peças destacadas para executar cada ação.',
      corte: true,
      // Passo interativo: a pessoa clica (ou toca) nas peças. Cada estado é uma pose parada
      // do clipe, com a dica e as peças que piscam; cada ação toca trechos do clipe e leva
      // a outro estado. O avanço automático não conta tempo aqui.
      interativo: {
        inicio: 'descarregada',
        capacidade: 10, // disparos por carregador
        velocidade: 1.5,
        estados: {
          descarregada: { instante: 8.1, pecas: ['Carregador'], dica: 'Clique no carregador para inseri-lo.' },
          municiada: {
            instante: 10,
            pecas: ['AlavancaManejo'],
            dica: 'Clique na alavanca de manejo para puxar e soltar: o ferrolho leva o primeiro cartucho à câmara.',
          },
          pronta: { instante: 13.55, pecas: ['Gatilho'], dica: 'Clique no gatilho para disparar.' },
          vazia: {
            instante: 20,
            pecas: ['Carregador'],
            dica: 'Carregador vazio: o ferrolho ficou preso atrás. Clique no carregador para trocá-lo.',
          },
          recarregada: {
            instante: 22.8,
            pecas: ['RetemFerrolho', 'AlavancaManejo'],
            dica: 'Clique no retém do ferrolho (lado esquerdo) ou na alavanca de manejo para soltar o ferrolho.',
          },
        },
        acoes: [
          { de: 'descarregada', peca: 'Carregador', trechos: [[8.1, 9.7]], para: 'municiada' },
          { de: 'municiada', peca: 'AlavancaManejo', trechos: [[10, 12.5]], para: 'pronta' },
          {
            de: 'pronta',
            peca: 'Gatilho',
            disparo: true,
            trechos: [[13.55, 14.5], [15.6, 16.95], [18.2, 19]],
            para: 'pronta',
            ultimo: { trechos: [[13.55, 14.5], [15.6, 16.95]], para: 'vazia' }, // último cartucho
          },
          { de: 'vazia', peca: 'Carregador', recarrega: true, trechos: [[20, 22.8]], para: 'recarregada' },
          { de: 'recarregada', peca: 'RetemFerrolho', trechos: [[22.8, 24.2]], para: 'pronta' },
          { de: 'recarregada', peca: 'AlavancaManejo', trechos: [[22.8, 24.2]], para: 'pronta' },
        ],
        // Resposta quando a peça clicada não vale no estado atual
        avisos: {
          Gatilho: 'Sem cartucho na câmara: o gatilho não dispara.',
          Carregador: 'O carregador já está no lugar.',
          AlavancaManejo: 'A alavanca de manejo não é necessária agora.',
          RetemFerrolho: 'O ferrolho não está preso atrás.',
        },
      },
      etiquetas: [{ texto: 'Retém do ferrolho', posicao: p(-10, -120, -110), alvo: p(-75, -21, -18) }],
      alertas: [
        {
          nivel: 'info',
          texto: 'Gire o modelo arrastando; clique sem arrastar para acionar uma peça. "Reiniciar" volta ao começo.',
        },
      ],
    },
  ],
};
