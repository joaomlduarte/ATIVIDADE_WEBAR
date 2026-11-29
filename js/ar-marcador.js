// Rastreamento do marcador com AR.js: abre a câmera, procura o marcador "Hiro"
// em cada quadro e atualiza a posição de "raizMarcador" em relação à câmera.
// A biblioteca só é baixada quando o modo com câmera é iniciado.

const DADOS_ARJS = 'https://cdn.jsdelivr.net/gh/AR-js-org/AR.js@3.4.8/data/';

// Erro com um código simples, que o app traduz em mensagem para o usuário
export class ErroDeRA extends Error {
  constructor(codigo, causa) {
    super(codigo);
    this.name = 'ErroDeRA';
    this.codigo = codigo;
    this.causa = causa;
  }
}

function comPrazo(promessa, segundos, codigo) {
  return Promise.race([
    promessa,
    new Promise((_, falha) => setTimeout(() => falha(new ErroDeRA(codigo)), segundos * 1000)),
  ]);
}

// fonte: 'camera' (padrão) ou 'imagem' (foto de teste com o marcador, para
// demonstrar o rastreamento em um computador sem câmera: ?modo=ra&fonte=imagem)
export async function iniciarRastreamento({ renderer, camera, raizMarcador, fonte = 'camera' }) {
  if (fonte === 'camera' && !navigator.mediaDevices?.getUserMedia) {
    throw new ErroDeRA(window.isSecureContext ? 'sem-suporte' : 'sem-https');
  }

  let biblioteca;
  try {
    biblioteca = await import('threex');
  } catch (causa) {
    throw new ErroDeRA('rede', causa);
  }
  const { ArToolkitSource, ArToolkitContext, ArMarkerControls } = biblioteca;

  // 1. Fonte de imagem: câmera traseira ou foto de teste
  const paisagem = window.innerWidth > window.innerHeight;
  let parametros = {
    sourceType: 'webcam',
    sourceWidth: paisagem ? 640 : 480,
    sourceHeight: paisagem ? 480 : 640,
  };
  if (fonte === 'imagem') {
    let foto;
    try {
      foto = await (await fetch(`${DADOS_ARJS}images/img.jpg`)).blob();
    } catch (causa) {
      throw new ErroDeRA('rede', causa);
    }
    parametros = { sourceType: 'image', sourceUrl: URL.createObjectURL(foto), sourceWidth: 640, sourceHeight: 480 };
  }

  const origem = new ArToolkitSource(parametros);

  // Desliga a câmera e tira o vídeo da página. Usado quando a abertura falha no meio
  // do caminho, para a câmera não ficar ligada nem os vídeos se acumularem a cada tentativa.
  const liberar = () => {
    const midia = origem.domElement;
    midia?.srcObject?.getTracks?.().forEach((trilha) => trilha.stop());
    midia?.remove?.();
    if (parametros.sourceUrl) URL.revokeObjectURL(parametros.sourceUrl);
  };

  try {
    await new Promise((pronto, falha) => origem.init(pronto, falha));
  } catch (causa) {
    liberar();
    const codigos = {
      NotAllowedError: 'permissao-negada',
      SecurityError: 'permissao-negada',
      NotFoundError: 'sem-camera',
      OverconstrainedError: 'sem-camera',
      NotReadableError: 'camera-ocupada',
      AbortError: 'camera-ocupada',
    };
    throw new ErroDeRA(codigos[causa?.name] ?? 'camera', causa);
  }

  try {
    return await prepararDeteccao();
  } catch (erro) {
    liberar();
    throw erro instanceof ErroDeRA ? erro : new ErroDeRA('camera', erro);
  }

  async function prepararDeteccao() {
    const midia = origem.domElement;
    if (midia.nodeName === 'VIDEO') {
      midia.muted = true;
      midia.play().catch(() => {});
      if (midia.readyState < 3) {
        await comPrazo(new Promise((pronto) => midia.addEventListener('canplay', pronto, { once: true })), 15, 'camera');
      }
    }
    const largura = midia.videoWidth || midia.naturalWidth;
    const altura = midia.videoHeight || midia.naturalHeight;

    // 2. Motor de detecção (ARToolKit) com os parâmetros de calibração da câmera
    const contexto = new ArToolkitContext({
      cameraParametersUrl: `${DADOS_ARJS}data/camera_para.dat`,
      detectionMode: 'mono',
    });
    await comPrazo(new Promise((pronto) => contexto.init(pronto)), 20, 'rede');

    const orientacao = largura > altura ? 'landscape' : 'portrait';
    contexto.arController.orientation = orientacao;
    contexto.arController.options.orientation = orientacao;

    // A câmera virtual passa a usar a mesma projeção da câmera real
    camera.projectionMatrix.copy(contexto.getProjectionMatrix());
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    // 3. Marcador: quando ele aparece, o AR.js posiciona "raizMarcador" sobre ele
    new ArMarkerControls(contexto, raizMarcador, {
      type: 'pattern',
      patternUrl: `${DADOS_ARJS}data/patt.hiro`,
      changeMatrixMode: 'modelViewMatrix',
    });

    // O desenho 3D usa a mesma proporção 4:3 do motor de detecção
    renderer.setPixelRatio(1);
    renderer.setSize(1280, 960, false);

    function redimensionar() {
      origem.onResizeElement();
      origem.copyElementSizeTo(renderer.domElement);
      if (contexto.arController?.canvas) origem.copyElementSizeTo(contexto.arController.canvas);
    }
    redimensionar();

    return {
      redimensionar,
      // Processa um quadro e informa se o marcador está visível
      atualizar() {
        if (origem.ready) contexto.update(origem.domElement);
        return raizMarcador.visible;
      },
    };
  }
}
