// Interface em HTML por cima da cena: tela inicial, barra superior,
// alertas, aviso de rastreamento e painel de passos.

const porId = (id) => document.getElementById(id);

const NIVEIS = {
  perigo: {
    nome: 'Perigo',
    icone: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v5"/><path d="M12 17.6v.1"/>',
  },
  atencao: {
    nome: 'Atenção',
    icone: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v5"/><path d="M12 17.6v.1"/>',
  },
  info: {
    nome: 'Informação',
    icone: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><path d="M12 7.4v.1"/>',
  },
  ok: {
    nome: 'Concluído',
    icone: '<circle cx="12" cy="12" r="9.5"/><path d="M7.5 12.5l3 3 6-7"/>',
  },
};

export class Hud {
  // "acoes" são as funções do app chamadas pelos botões:
  // iniciarRA, iniciar3D, anterior, proximo, repetir, irPara(indice), alternarModo
  constructor(roteiro, acoes) {
    this.total = roteiro.passos.length;

    for (const id of ['titulo-app', 'inicio-titulo']) porId(id).textContent = roteiro.titulo;
    for (const id of ['area-app', 'inicio-area']) porId(id).textContent = roteiro.area;
    porId('inicio-resumo').textContent = roteiro.resumo;
    porId('inicio-aviso').textContent = roteiro.aviso ?? '';
    porId('inicio-aviso').hidden = !roteiro.aviso;
    document.title = `Guia RA · ${roteiro.titulo}`;

    this.pontos = roteiro.passos.map((passo, indice) => {
      const ponto = document.createElement('button');
      ponto.type = 'button';
      ponto.setAttribute('aria-label', `Passo ${indice + 1}: ${passo.titulo}`);
      ponto.addEventListener('click', () => acoes.irPara(indice));
      porId('pontos').append(ponto);
      return ponto;
    });

    porId('botao-iniciar-ra').addEventListener('click', acoes.iniciarRA);
    porId('botao-iniciar-3d').addEventListener('click', acoes.iniciar3D);
    porId('botao-anterior').addEventListener('click', acoes.anterior);
    porId('botao-proximo').addEventListener('click', acoes.proximo);
    porId('botao-repetir').addEventListener('click', acoes.repetir);
    porId('botao-modo').addEventListener('click', acoes.alternarModo);
    porId('botao-apoio').addEventListener('click', acoes.alternarApoio);
    porId('botao-auto').addEventListener('click', acoes.alternarAuto);
    porId('botao-vista').addEventListener('click', acoes.alternarVista);

    window.addEventListener('keydown', (evento) => {
      if (!porId('inicio').hidden || evento.target.closest('input, textarea')) return;
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return; // Ctrl+R e afins são do navegador
      if (evento.key === 'ArrowRight') acoes.proximo();
      else if (evento.key === 'ArrowLeft') acoes.anterior();
      else if (evento.key.toLowerCase() === 'r') acoes.repetir();
      else if (evento.key === ' ' && !evento.target.closest('button, a')) {
        evento.preventDefault();
        acoes.alternarAuto();
      }
    });
  }

  // ---------------------------------------------------------- passo interativo
  // Mostra, no lugar da descrição, o que a pessoa deve clicar agora
  interativo({ dica, aviso, ocupado, disparos, capacidade }) {
    const contagem = capacidade ? ` Disparos: ${disparos} de ${capacidade}.` : '';
    porId('passo-descricao').textContent = (ocupado ? 'Em movimento…' : aviso ? `${aviso} ${dica}` : dica) + contagem;
  }

  // ---------------------------------------------------------- avanço automático
  // Estado do botão: ligado (com os segundos do passo atual) ou pausado
  auto(ativo, segundos) {
    porId('botao-auto').setAttribute('aria-pressed', String(ativo));
    if (segundos === null) {
      porId('auto-texto').textContent = 'Passo interativo · o avanço automático espera aqui';
      return;
    }
    porId('auto-texto').textContent = ativo
      ? `Avanço automático · ${segundos} s por passo · toque para pausar`
      : 'Avanço automático pausado · toque para retomar';
  }

  // Quanto do tempo do passo já passou (0 a 1)
  progressoDoAuto(fracao) {
    porId('auto-barra').style.width = `${Math.round(Math.min(Math.max(fracao, 0), 1) * 1000) / 10}%`;
  }

  // ---------------------------------------------------------- tela inicial
  progressoDaCarga(fracao) {
    porId('inicio-carga').textContent = `Carregando o modelo 3D… ${Math.round(fracao * 100)}%`;
  }

  modeloPronto() {
    porId('inicio-carga').textContent = 'Modelo 3D pronto.';
    this.liberarInicio(true);
  }

  liberarInicio(liberado) {
    porId('botao-iniciar-ra').disabled = !liberado;
    porId('botao-iniciar-3d').disabled = !liberado;
  }

  avisoDeInicio(texto) {
    porId('inicio-erro').hidden = true;
    porId('inicio-carga').textContent = texto;
  }

  erroDeInicio(texto) {
    porId('inicio').hidden = false;
    porId('inicio-carga').textContent = '';
    porId('inicio-erro').textContent = texto;
    porId('inicio-erro').hidden = false;
  }

  // ---------------------------------------------------------- experiência
  entrarNoModo(modo) {
    document.documentElement.classList.add(modo === 'ra' ? 'modo-ra' : 'modo-3d');
    porId('selo-modo').textContent = modo === 'ra' ? 'RA' : '3D';
    porId('botao-modo').textContent = modo === 'ra' ? 'Ver em 3D' : 'Usar câmera';
    porId('botao-apoio').hidden = modo !== 'ra';
    porId('botao-vista').hidden = modo !== '3d'; // no modo RA a câmera é a do aparelho
    porId('inicio').hidden = true;
    for (const id of ['barra', 'alertas', 'painel']) porId(id).hidden = false;
  }

  // Botão da vista do modo 3D: mostra a vista para a qual o toque leva
  vista(primeiraPessoa) {
    porId('botao-vista').textContent = primeiraPessoa ? 'Vista livre' : '1ª pessoa';
  }

  // Botão que informa onde o marcador está: deitado na mesa ou em pé, na parede ou em outra tela
  apoio(naParede) {
    const botao = porId('botao-apoio');
    botao.textContent = naParede ? 'Na parede' : 'Na mesa';
    botao.setAttribute('aria-label', `Marcador ${naParede ? 'na parede ou em outra tela' : 'deitado na mesa'}. Toque para trocar.`);
  }

  // Aviso no centro da tela enquanto o marcador não é encontrado (null = esconder)
  status(texto) {
    if (texto === this._status) return;
    this._status = texto;
    porId('status').hidden = !texto;
    porId('status-texto').textContent = texto ?? '';
  }

  mostrarPasso(indice, passo) {
    porId('contador').textContent = passo.capitulo
      ? `${passo.capitulo} · ${indice + 1}/${this.total}`
      : `Passo ${indice + 1} de ${this.total}`;
    porId('passo-titulo').textContent = passo.titulo;
    porId('passo-descricao').textContent = passo.descricao;
    porId('botao-anterior').disabled = indice === 0;
    porId('botao-repetir').disabled = !(passo.animacao || passo.interativo);
    porId('rotulo-repetir').textContent = passo.interativo ? 'Reiniciar' : 'Repetir';
    porId('rotulo-proximo').textContent = indice === this.total - 1 ? 'Recomeçar' : 'Próximo';

    this.pontos.forEach((ponto, i) => {
      if (i === indice) ponto.setAttribute('aria-current', 'step');
      else ponto.removeAttribute('aria-current');
      ponto.classList.toggle('feito', i < indice);
    });

    const alertas = porId('alertas');
    alertas.replaceChildren();
    for (const alerta of passo.alertas ?? []) {
      const nivel = NIVEIS[alerta.nivel] ? alerta.nivel : 'atencao';
      const caixa = document.createElement('div');
      caixa.className = `alerta alerta--${nivel}`;
      caixa.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${NIVEIS[nivel].icone}</svg>`;

      const texto = document.createElement('div');
      const rotulo = document.createElement('span');
      rotulo.className = 'alerta__nivel';
      rotulo.textContent = NIVEIS[nivel].nome;
      texto.append(rotulo, alerta.texto);
      caixa.append(texto);
      alertas.append(caixa);
    }
  }
}
