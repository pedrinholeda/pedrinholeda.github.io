// Topo: uma caneca de café em 3D desenhada com caracteres, com vapor de
// verdade (partículas) saindo dela.
//
// Como funciona: cada célula da grade de caracteres lança um raio contra uma
// cena modelada com funções de distância (corpo oco, alça, café e pires).
// A geometria é calculada uma vez por tamanho de tela; a cada quadro só se
// refaz a luz, a faixa impressa que gira, a espuma do café e o vapor.
//
// O topo inteiro é a cena, como no ascii-sharks: o vapor se espalha pela tela
// com correntes e vento, e uma "piscina calma" atrás do texto o deixa legível.
// No desktop a caneca é grande e apoiada fora do quadro; no celular vira fundo.
//
// Interações: o cursor arrasta o vapor, puxa a luz e deixa um rastro de
// glifos salmão; clicar abre uma onda no vapor; segurar sopra; clicar no
// café mexe a espuma. É decoração: o canvas não recebe
// cliques, pausa fora da tela e vira um quadro parado com "reduzir movimento".
(function () {
  const canvas = document.getElementById("ascii-hero");
  if (!canvas) return;
  const hero = canvas.parentElement;
  const lugar = hero.querySelector(".caneca-lugar");
  const ctx = canvas.getContext("2d");
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Do mais vazio ao mais denso. Rampa curta e encorpada, e glifos leves no
  // contorno: técnica do ascii-sharks (github.com/stackedlol/ascii-sharks, MIT).
  const RAMPA = ":;t%SX8#@";
  const CONTORNO = ".',`"; // contorno com pouca cobertura
  const CONTORNO_CHEIO = ":;"; // contorno quase todo coberto
  const RAMPA_PIRES = ".:;t%S"; // o pires fica mais leve que a caneca
  const RAMPA_RASTRO = ".:+*";
  const RAMPA_VAPOR = "·:;~="; // névoa: do fiapo ralo ao miolo da nuvem
  // Ruído fixo por célula (primo, para não repetir em colunas).
  const RUIDO = Float32Array.from({ length: 1021 }, (_, i) => {
    const v = Math.sin(i * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  });
  const FAIXA = "CAFÉ E CÓDIGO · PL-01 · ";
  const FPS = 30;

  // ---------- Estado ----------
  let largura = 0;
  let altura = 0;
  let fonte = 11;
  let celW = 7;
  let celH = 13;
  let colunas = 0;
  let linhas = 0;
  let escala = 100; // px por unidade da cena
  let alvo = { x: 0, y: 0 }; // onde o centro da caneca cai na tela
  let celulas = []; // geometria em cache: uma entrada por célula atingida
  let ocupado = new Uint8Array(0); // células cobertas pela caneca
  let densidade = new Float32Array(0); // vapor acumulado por célula
  let particulas = [];
  let ponteiro = { x: -1e4, y: -1e4, vx: 0, vy: 0, ativo: false, soprando: false, t: 0 };
  let mexida = 0; // energia da colher no café (decai)
  let faseCafe = 0; // ângulo do redemoinho, acumulado quadro a quadro
  let visivel = true;
  let quadro = 0;
  let ultimo = 0;
  let relogio = 0; // segundos de animação
  let figuraNome = "caneca";
  let trocaEm = 0;
  let refazerEm = 0;
  let boca = { centro: { x: 0, y: 0 }, rx: 1, ry: 1 };
  let estreito = false; // celular: a caneca vira fundo do texto
  let calma = new Float32Array(0); // 1 longe do texto, ~0.15 atrás dele
  let rastro = new Float32Array(0); // por onde o cursor passou (apaga devagar)
  let ondas = []; // cliques: anéis que se abrem no vapor

  // ---------- Câmera ----------
  // Ortográfica, olhando de cima num ângulo de ~24 graus.
  const INCLINACAO = 0.58;
  const SEN = Math.sin(INCLINACAO);
  const COS = Math.cos(INCLINACAO);
  const DIR = [0, -SEN, COS]; // para onde o raio anda
  const CIMA = [0, COS, SEN]; // "cima" da tela no mundo
  const CENTRO = [0, 0.55, 0]; // ponto da cena no centro do lugar

  function paraTela(x, y, z) {
    const dx = x - CENTRO[0];
    const dy = y - CENTRO[1];
    const dz = z - CENTRO[2];
    return {
      x: alvo.x + dx * escala,
      y: alvo.y - (dy * CIMA[1] + dz * CIMA[2]) * escala,
    };
  }

  // ---------- Formas ----------
  const comp = (x, y) => Math.sqrt(x * x + y * y);
  function cilindro(x, y, z, r, meiaAltura) {
    const dx = comp(x, z) - r;
    const dy = Math.abs(y) - meiaAltura;
    return Math.min(Math.max(dx, dy), 0) + comp(Math.max(dx, 0), Math.max(dy, 0));
  }
  function caixa(x, y, z, bx, by, bz, raio) {
    const qx = Math.abs(x) - bx + raio;
    const qy = Math.abs(y) - by + raio;
    const qz = Math.abs(z) - bz + raio;
    const fora = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    return fora + Math.min(Math.max(qx, qy, qz), 0) - raio;
  }

  // Cada cena devolve [distância, material]. Materiais: 1 louça, 2 café,
  // 3 pires, 4 tela do celular, 5 poça, 6 corpo do celular.
  const R_CORPO = 0.62;
  const R_DENTRO = 0.55;
  const Y_CAFE = 1.17;

  function canecaEm(x, y, z) {
    // Corpo oco com cantos levemente arredondados
    const fora = cilindro(x, y - 0.66, z, R_CORPO - 0.03, 0.6 - 0.03) - 0.03;
    const dentro = cilindro(x, y - 1.05, z, R_DENTRO, 0.92);
    let d = Math.max(fora, -dentro);
    let mat = 1;
    // Café
    const cafe = cilindro(x, y - Y_CAFE, z, R_DENTRO, 0.012);
    if (cafe < d) {
      d = cafe;
      mat = 2;
    }
    // Alça: um toro em pé, à direita e um pouco para trás
    const a = -0.45;
    const hx = Math.cos(a) * x - Math.sin(a) * z;
    const hz = Math.sin(a) * x + Math.cos(a) * z;
    const tx = hx - (R_CORPO + 0.14);
    const ty = y - 0.68;
    const toro = Math.max(comp(comp(tx, ty) - 0.27, hz) - 0.07, R_CORPO - 0.08 - hx);
    if (toro < d) {
      d = toro;
      mat = 1;
    }
    return [d, mat];
  }

  function piresEm(x, y, z) {
    const prato = cilindro(x, y + 0.03, z, 0.9, 0.025) - 0.02;
    const aba = comp(comp(x, z) - 0.88, y - 0.01) - 0.045;
    return Math.min(prato, aba);
  }

  // Celular em pé, sem pires, deitado um pouco para trás e de frente: virado,
  // as linhas da tela cortariam as linhas de caracteres na diagonal e o
  // contorno ficaria serrilhado. A borda de cima mostra a espessura.
  const CEL_GIRO = 0;
  const CEL_DEITA = 0.34;
  const CEL_LARG = 0.42;
  const CEL_ALT = 0.86;
  const CEL_MEIO = CEL_ALT + 0.02;
  const TELA_LARG = CEL_LARG - 0.045;
  const TELA_ALT = CEL_ALT - 0.045;
  function noCelular(x, y, z) {
    const gx = Math.cos(CEL_GIRO) * x - Math.sin(CEL_GIRO) * z;
    const gz = Math.sin(CEL_GIRO) * x + Math.cos(CEL_GIRO) * z;
    const ly = y * Math.cos(CEL_DEITA) + gz * Math.sin(CEL_DEITA);
    const lz = -y * Math.sin(CEL_DEITA) + gz * Math.cos(CEL_DEITA);
    return [gx, ly, lz];
  }

  // Poça do café derramado. Nasce no lábio de baixo da boca da caneca deitada
  // e se espalha numa forma irregular (sem círculo perfeito), ligada à boca
  // por uma "língua" de café. Cresce até o tamanho cheio em ~1,4 s.
  const POCA = { x: -0.62, z: -0.5, raio: 0.66 };
  const LABIO = { x: -0.2, z: -0.26 }; // onde o café sai da caneca
  const crescePoca = (t) => Math.min(1, 0.15 + Math.max(0, t) * 0.6);
  // Distância no plano da mesa até a borda da poça (negativa dentro). Não é
  // uma distância exata, mas a poça é fina e o raio chega de cima.
  function pocaNoPlano(x, z, k) {
    const dx = x - POCA.x;
    const dz = z - POCA.z;
    const a = Math.atan2(dz, dx);
    const r = POCA.raio * k * (1 + 0.13 * Math.sin(3 * a + 0.7) + 0.08 * Math.sin(5 * a + 2.1) + 0.04 * Math.sin(9 * a + 0.3));
    const blob = comp(dx, dz) - r;
    const ax = POCA.x - LABIO.x;
    const az = POCA.z - LABIO.z;
    const h = Math.max(0, Math.min(1, ((x - LABIO.x) * ax + (z - LABIO.z) * az) / (ax * ax + az * az)));
    const lingua = comp(x - LABIO.x - ax * h, z - LABIO.z - az * h) - 0.17 * Math.min(1, k * 2);
    return Math.min(blob, lingua);
  }

  const cenas = {
    caneca(x, y, z) {
      const [d, mat] = canecaEm(x, y, z);
      const p = piresEm(x, y, z);
      return p < d ? [p, 3] : [d, mat];
    },
    celular(x, y, z) {
      const [lx, ly, lz] = noCelular(x, y, z);
      const corpo = caixa(lx, ly - CEL_MEIO, lz, CEL_LARG, CEL_ALT, 0.045, 0.11);
      // A frente (virada para a câmera) é tela; o resto, alumínio escuro.
      const tela = lz < -0.03 && Math.abs(lx) < TELA_LARG && Math.abs(ly - CEL_MEIO) < TELA_ALT;
      return [corpo, tela ? 4 : 6];
    },
    derramada(x, y, z, t) {
      // Caneca deitada, boca para a esquerda e um pouco para a frente
      const g = -0.6;
      const gx = Math.cos(g) * (x - 0.3) - Math.sin(g) * (z - 0.1);
      const gz = Math.sin(g) * (x - 0.3) + Math.cos(g) * (z - 0.1);
      const py = y - (R_CORPO - 0.02);
      // Gira 90 graus no eixo z: o fundo vai para a direita
      const [d, mat] = canecaEm(py, -gx + 0.66, gz);
      let res = [d, mat === 2 ? 1 : mat];
      // O resto do café, deitado no fundo de dentro da caneca: aparece pela
      // boca como uma lâmina de café.
      const dentro = Math.max(cilindro(py, -gx + 0.66 - 1.05, gz, R_DENTRO - 0.01, 0.9), y - 0.12);
      if (dentro < res[0]) res = [dentro, 5];
      // Poça que nasce no lábio e se espalha pela mesa
      const poca = Math.max(pocaNoPlano(x, z, crescePoca(t)), Math.abs(y + 0.004) - 0.006);
      if (poca < res[0]) res = [poca, 5];
      const p = piresEm(x, y, z);
      if (p < res[0]) res = [p, 3];
      return res;
    },
  };

  // ---------- Geometria em cache ----------
  function normalizar(v) {
    const n = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / n, v[1] / n, v[2] / n];
  }
  const LUZ_BASE = normalizar([-0.55, 0.78, -0.42]);

  function normal(cena, x, y, z, t) {
    const e = 0.002;
    const nx = cena(x + e, y, z, t)[0] - cena(x - e, y, z, t)[0];
    const ny = cena(x, y + e, z, t)[0] - cena(x, y - e, z, t)[0];
    const nz = cena(x, y, z + e, t)[0] - cena(x, y, z - e, t)[0];
    const n = Math.hypot(nx, ny, nz) || 1;
    return [nx / n, ny / n, nz / n];
  }

  function sombra(cena, x, y, z, t) {
    // Marcha até a luz; se bater em algo, está na sombra.
    let s = 0.04;
    for (let i = 0; i < 24 && s < 3; i++) {
      const d = cena(x + LUZ_BASE[0] * s, y + LUZ_BASE[1] * s, z + LUZ_BASE[2] * s, t)[0];
      if (d < 0.002) return 0.4;
      s += Math.max(d, 0.02);
    }
    return 1;
  }

  function tempoFigura() {
    return (performance.now() - trocaEm) / 1000;
  }

  function construir() {
    const cena = cenas[figuraNome];
    const t = figuraNome === "derramada" ? tempoFigura() : 0;
    celulas = [];
    ocupado = new Uint8Array(colunas * linhas);
    // Só a caixa em volta da cena
    const meiaL = 1.5 * escala;
    const c0 = Math.max(0, Math.floor((alvo.x - meiaL) / celW));
    const c1 = Math.min(colunas, Math.ceil((alvo.x + meiaL) / celW));
    const l0 = Math.max(0, Math.floor((alvo.y - 1.75 * escala) / celH));
    const l1 = Math.min(linhas, Math.ceil((alvo.y + 1.0 * escala) / celH));
    // Lança um raio pelo ponto (px, py) da tela; devolve o acerto ou null.
    function raio(px, py) {
      const s = (px - alvo.x) / escala;
      const u = (alvo.y - py) / escala;
      // Origem do raio: no plano da câmera, recuada
      const ox = CENTRO[0] + s;
      const oy = CENTRO[1] + u * CIMA[1] - 4 * DIR[1];
      const oz = CENTRO[2] + u * CIMA[2] - 4 * DIR[2];
      let dist = 0;
      for (let i = 0; i < 64 && dist < 8; i++) {
        const x = ox + DIR[0] * dist;
        const y = oy + DIR[1] * dist;
        const z = oz + DIR[2] * dist;
        const [d, mat] = cena(x, y, z, t);
        if (d < 0.0015) return { x, y, z, mat };
        dist += d * 0.9;
      }
      return null;
    }
    function celula(c, l, acerto, cob) {
      const { x, y, z, mat } = acerto;
      const n = normal(cena, x, y, z, t);
      celulas.push({
        c,
        l,
        mat,
        n,
        x,
        y,
        z,
        sombra: sombra(cena, x + n[0] * 0.01, y + n[1] * 0.01, z + n[2] * 0.01, t),
        angulo: Math.atan2(z, x),
        cob,
      });
      ocupado[l * colunas + c] = 1;
    }
    const centro = new Uint8Array(colunas * linhas);
    for (let l = l0; l < l1; l++) {
      for (let c = c0; c < c1; c++) {
        const acerto = raio(c * celW + celW / 2, l * celH + celH / 2);
        if (!acerto) continue;
        centro[l * colunas + c] = 1;
        celula(c, l, acerto, 1);
      }
    }
    // Contorno com cobertura parcial (técnica do ascii-sharks): nas células
    // da borda, quatro raios por célula dizem quanto dela a caneca cobre.
    const SUB = [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ];
    const porIndice = new Map(celulas.map((k) => [k.l * colunas + k.c, k]));
    for (let l = Math.max(1, l0); l < Math.min(linhas - 1, l1); l++) {
      for (let c = Math.max(1, c0); c < Math.min(colunas - 1, c1); c++) {
        const i = l * colunas + c;
        const v = centro[i];
        const vizinhoDiferente =
          centro[i - 1] !== v || centro[i + 1] !== v || centro[i - colunas] !== v || centro[i + colunas] !== v;
        if (!vizinhoDiferente) continue;
        let acertos = 0;
        let primeiro = null;
        for (const [fx, fy] of SUB) {
          const a = raio(c * celW + fx * celW, l * celH + fy * celH);
          if (a) {
            acertos++;
            primeiro = primeiro || a;
          }
        }
        const cob = acertos / SUB.length;
        const k = porIndice.get(i);
        if (k) k.cob = Math.max(0.25, cob);
        else if (primeiro) celula(c, l, primeiro, cob);
      }
    }
    // A boca do café, na tela, para o vapor e para o clique.
    boca = {
      centro: paraTela(0, Y_CAFE, 0),
      rx: R_DENTRO * escala,
      ry: R_DENTRO * escala * SEN,
    };
  }

  // ---------- Medidas ----------
  // Onde um elemento do topo começa, em px a partir do topo do hero, sem
  // contar transform: o texto e os botões entram deslizando (AOS) e, medidos no
  // meio da animação, pareceriam ~200px mais baixos. null se não estiver no hero.
  function topoNoTopo(el) {
    let y = 0;
    for (let e = el; e; e = e.offsetParent) {
      if (e === hero) return y;
      y += e.offsetTop;
    }
    return null;
  }

  function baseNoTopo(el) {
    const topo = topoNoTopo(el);
    return topo === null ? null : topo + el.offsetHeight;
  }

  // Tamanho da caneca em unidades de escala, medido nas células que ela cobre:
  // a borda de trás da boca fica ~0,97 acima do alvo, a frente do pires ~1,0
  // abaixo, o pires ~0,95 à esquerda e a asa ~1,0 à direita.
  const ACIMA = 1.0;
  const ABAIXO = 1.0;
  const DIREITA = 1.0;

  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = hero.clientWidth;
    altura = hero.clientHeight;
    estreito = largura < 1024;
    // Letras maiores leem melhor: a célula cresce com a tela (ascii-sharks).
    fonte = largura < 700 ? 9 : Math.max(11, Math.min(14, Math.round(largura / 110)));
    celW = fonte * 0.62;
    celH = fonte * 1.12;
    colunas = Math.ceil(largura / celW);
    linhas = Math.ceil(altura / celH);
    canvas.width = Math.round(largura * dpr);
    canvas.height = Math.round(altura * dpr);
    canvas.style.width = `${largura}px`;
    canvas.style.height = `${altura}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = "top";

    const caixaHero = hero.getBoundingClientRect();
    if (!estreito && lugar && lugar.offsetWidth) {
      // Desktop: caneca na coluna da direita, com o meio na altura do meio do
      // texto, a asa na borda direita do conteúdo e o pires inteiro na
      // primeira tela.
      const r = lugar.getBoundingClientRect();
      const texto = hero.querySelector(".conteudo-inicio");
      const topoTexto = texto ? topoNoTopo(texto) : null;
      const meio = topoTexto !== null ? topoTexto + texto.offsetHeight / 2 : altura / 2;
      const tela = Math.min(altura, window.innerHeight - (caixaHero.top + window.scrollY));
      const cabe = (tela - 12 - meio) / ((ABAIXO + ACIMA) / 2);
      escala = Math.max(60, Math.min(altura * 0.3, r.width / 1.95, cabe));
      alvo = {
        x: r.right - caixaHero.left - escala * DIREITA - celW, // uma célula de margem: a grade arredonda
        y: meio + (escala * (ACIMA - ABAIXO)) / 2,
      };
    } else {
      // Celular: a caneca fica no meio, abaixo dos botões (nunca por trás
      // deles), e o vapor sobe por trás do texto. Encolhe para caber no
      // espaço que sobra embaixo do topo.
      const folga = 16;
      const respiro = 28; // entre os botões e a boca da caneca
      const botoes = hero.querySelector(".conteudo-inicio .cta-group");
      const fimBotoes = botoes ? baseNoTopo(botoes) : null;
      const topoLivre = fimBotoes !== null ? fimBotoes + respiro : altura * 0.6;
      const cabe = (altura - topoLivre - folga) / (ACIMA + ABAIXO);
      escala = Math.max(40, Math.min(largura / 2.6, altura * 0.19, cabe));
      alvo = { x: largura / 2, y: topoLivre + escala * ACIMA };
    }
    densidade = new Float32Array(colunas * linhas);
    rastro = new Float32Array(colunas * linhas);
    ondas = [];

    // Piscina calma atrás do texto: vapor e (no celular) a caneca ficam fracos ali.
    calma = new Float32Array(colunas * linhas).fill(1);
    const texto = hero.querySelector(".conteudo-inicio");
    if (texto) {
      const t = texto.getBoundingClientRect();
      const cx = t.left - caixaHero.left + t.width / 2;
      const cy = t.top - caixaHero.top + t.height / 2;
      const rx = t.width * 0.62;
      const ry = t.height * 0.62;
      for (let l = 0; l < linhas; l++) {
        for (let c = 0; c < colunas; c++) {
          const ex = (c * celW + celW / 2 - cx) / rx;
          const ey = (l * celH + celH / 2 - cy) / ry;
          const e = ex * ex + ey * ey;
          const f = Math.max(0, Math.min(1, (e - 0.45) / 0.7));
          calma[l * colunas + c] = 0.15 + 0.85 * f * f * (3 - 2 * f);
        }
      }
    }
    construir();
    particulas = [];
  }

  // ---------- Cores do tema ----------
  // Qualquer cor do CSS vira [r, g, b]: o canvas normaliza o fillStyle.
  const conversor = document.createElement("canvas").getContext("2d");
  function rgb(cor) {
    conversor.fillStyle = "#000";
    conversor.fillStyle = cor;
    const h = conversor.fillStyle;
    if (h[0] === "#") return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    return (h.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
  }

  // Tons da louça, da sombra à luz, como no ascii-sharks: cada célula da
  // caneca ganha um fundo pintado e a letra vem por cima, como textura. No
  // claro vai da tinta ao papel (grafite); no escuro, do preto ao branco.
  const NIVEIS = 48;
  let paleta = { chave: "", tons: [], letra: "#000" };
  function cores() {
    const css = getComputedStyle(document.documentElement);
    const tinta = css.getPropertyValue("--fg").trim() || "#f6f6f6";
    const fundo = css.getPropertyValue("--bg").trim() || "#000";
    const claro = document.documentElement.dataset.tema === "claro";
    const cafe = css.getPropertyValue("--cafe").trim() || "#a0673f";
    const chave = `${tinta}|${fundo}|${claro}|${cafe}`;
    if (paleta.chave !== chave) {
      const degrade = (de, ate) =>
        Array.from({ length: NIVEIS }, (_, i) => {
          const k = i / (NIVEIS - 1);
          return `rgb(${de.map((v, j) => Math.round(v + (ate[j] - v) * k)).join(",")})`;
        });
      const tons = degrade(rgb(claro ? tinta : fundo), rgb(claro ? fundo : tinta));
      // Café: do fundo da xícara, quase preto, à crema clara da borda.
      const base = rgb(cafe);
      const tonsCafe = degrade(
        base.map((v) => v * 0.28),
        base.map((v, j) => v + ([240, 214, 176][j] - v) * 0.6),
      );
      // Letra escura por cima do tom: some na sombra e marca a luz.
      paleta = { chave, tons, tonsCafe, letra: claro ? "#161616" : "#0e0f13", letraClara: tons[NIVEIS - 1] };
    }
    return {
      tinta,
      cafe,
      tonsCafe: paleta.tonsCafe,
      destaque: css.getPropertyValue("--destaque-texto").trim() || "#ff4f5e",
      claro,
      tons: paleta.tons,
      letra: paleta.letra,
      letraClara: paleta.letraClara,
    };
  }
  // Tom da louça para um brilho b (0 a 1). Nem a luz chega ao papel, nem a
  // sombra à tinta: a caneca sempre se destaca do fundo.
  function tom(tons, b) {
    const k = 0.3 + Math.max(-0.5, Math.min(1, b)) * 0.58;
    return tons[Math.round(k * (NIVEIS - 1))];
  }

  // ---------- Vapor ----------
  function maxParticulas() {
    return estreito ? 340 : 620;
  }

  // Sorteio do vapor. Com "reduzir movimento" usa uma semente fixa, para o
  // quadro parado sair igual mesmo quando é redesenhado.
  let sorteio = Math.random;
  function comSemente(semente) {
    let a = semente;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function nova() {
    // Três fios de vapor, cada um saindo de um ponto do café.
    const fio = Math.floor(sorteio() * 3);
    const a = sorteio() * Math.PI * 2;
    const r = Math.sqrt(sorteio()) * 0.22;
    return {
      fio,
      x: boca.centro.x + ((fio - 1) * 0.42 + Math.cos(a) * r) * boca.rx,
      y: boca.centro.y + Math.sin(a) * boca.ry * r,
      vx: (sorteio() - 0.5) * escala * 0.05,
      vy: -escala * (0.14 + sorteio() * 0.14),
      vida: 1,
      dura: 6 + sorteio() * 4,
      semente: sorteio() * 100,
    };
  }

  function vaporPasso(dt, t) {
    if (figuraNome !== "caneca") {
      particulas.length = 0;
      return;
    }
    const total = maxParticulas() * (1 + Math.min(1, mexida) * 0.6);
    const porQuadro = Math.ceil((total / 6) * dt);
    for (let i = 0; i < porQuadro && particulas.length < total; i++) particulas.push(nova());

    const sobe = escala * 0.32; // empuxo, proporcional ao tamanho
    for (let i = particulas.length - 1; i >= 0; i--) {
      const p = particulas[i];
      p.vida -= dt / p.dura;
      if (p.vida <= 0 || p.y < -60 || p.x < -80 || p.x > largura + 80) {
        particulas.splice(i, 1);
        continue;
      }
      const idade = 1 - p.vida;
      // Sobe e ondula; quanto mais velha, mais solta.
      p.vy -= sobe * 0.6 * dt;
      p.vx +=
        (Math.sin(p.y * 0.021 + t * 1.1 + p.semente) * 0.3 +
          Math.sin(p.y * 0.047 - t * 1.7 + p.semente * 0.5) * 0.15) *
        escala *
        idade *
        dt;
      // Campo de correntes: redemoinhos lentos pela tela toda. Sem vento para
      // o lado: o vapor sobe por cima da caneca, longe da "piscina calma"
      // atrás do texto, onde seria apagado.
      p.vx += (Math.sin(p.y * 0.011 + t * 0.5 + p.semente * 0.1) * 34 + Math.sin(p.x * 0.008 - t * 0.3) * 18) * idade * dt;
      p.vy += Math.cos(p.x * 0.01 + t * 0.4 + p.semente) * 14 * idade * dt;
      // Cliques: o anel que passa empurra o vapor para fora
      for (const o of ondas) {
        const raioOnda = (t - o.t) * escala * 1.4;
        const dx = p.x - o.x;
        const dy = p.y - o.y;
        const d = Math.hypot(dx, dy) || 1;
        const faixa = Math.abs(d - raioOnda);
        if (faixa < escala * 0.25) {
          const f = (1 - faixa / (escala * 0.25)) * (1 - (t - o.t) / 1.4);
          p.vx += (dx / d) * 520 * f * dt;
          p.vy += (dy / d) * 520 * f * dt;
        }
      }
      // O cursor arrasta o vapor por onde passa
      if (ponteiro.ativo) {
        const dx = p.x - ponteiro.x;
        const dy = p.y - ponteiro.y;
        const d2 = dx * dx + dy * dy;
        const alcance = escala * 0.55;
        if (d2 < alcance * alcance) {
          const f = 1 - Math.sqrt(d2) / alcance;
          p.vx += ponteiro.vx * f * f * 22 * dt;
          p.vy += ponteiro.vy * f * f * 22 * dt;
          if (ponteiro.soprando) {
            const d = Math.sqrt(d2) || 1;
            p.vx += (dx / d) * 900 * f * dt;
            p.vy += (dy / d) * 900 * f * dt;
          }
        }
      }
      p.vx *= 1 - 0.9 * dt;
      p.vy *= 1 - 0.3 * dt;
      p.vy = Math.max(p.vy, -sobe * 2.2);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function vaporDensidade(t) {
    densidade.fill(0);
    for (const p of particulas) {
      const idade = 1 - p.vida;
      const peso = Math.min(1, idade * 5) * p.vida * 0.6; // entra e sai suave
      const espalha = 1 + idade * 2.6; // em células: fiapos que se abrem devagar
      // Cada fio ondula em S, mais solto quanto mais alto.
      const fase = p.fio * 2.1;
      const onda = Math.sin(p.y * 0.016 + t * 1.2 + fase) * escala * 0.22 * idade;
      const c = (p.x + onda) / celW;
      const l = p.y / celH;
      const raio = Math.ceil(espalha);
      for (let dl = -raio; dl <= raio; dl++) {
        const ll = Math.floor(l) + dl;
        if (ll < 0 || ll >= linhas) continue;
        for (let dc = -raio; dc <= raio; dc++) {
          const cc = Math.floor(c) + dc;
          if (cc < 0 || cc >= colunas) continue;
          const ex = (cc + 0.5 - c) / espalha;
          const ey = (ll + 0.5 - l) / (espalha * 0.75);
          const g = Math.exp(-(ex * ex + ey * ey) * 1.6);
          densidade[ll * colunas + cc] += (peso * g) / espalha;
        }
      }
    }
  }

  // ---------- Desenho ----------
  const TAMANHOS = [1.05, 1.45, 1.9, 2.4]; // em fontes: a gota cresce ao subir
  let particulasNaTela = 0;
  function desenharParticulas(tinta, alfaVapor) {
    ctx.fillStyle = tinta;
    particulasNaTela = 0;
    for (let faixa = 0; faixa < TAMANHOS.length; faixa++) {
      ctx.font = `600 ${fonte * TAMANHOS[faixa]}px "JetBrains Mono", ui-monospace, monospace`;
      for (const p of particulas) {
        const idade = 1 - p.vida;
        if (Math.min(TAMANHOS.length - 1, Math.floor(idade * TAMANHOS.length)) !== faixa) continue;
        const onda = Math.sin(p.y * 0.016 + relogio * 1.2 + p.fio * 2.1) * escala * 0.22 * idade;
        const x = p.x + onda;
        const c = Math.floor(x / celW);
        const l = Math.floor(p.y / celH);
        if (c < 0 || c >= colunas || l < 0 || l >= linhas || ocupado[l * colunas + c]) continue;
        const peso = Math.min(1, idade * 5) * p.vida;
        const a = alfaVapor * 2.1 * peso * calma[l * colunas + c];
        if (a < 0.03) continue;
        ctx.globalAlpha = Math.min(1, a);
        particulasNaTela++;
        ctx.fillText(idade < 0.2 ? "°" : p.semente % 7 < 1 ? "°" : "·", x, p.y);
      }
    }
  }

  function caractere(rampa, b) {
    const i = Math.max(0, Math.min(rampa.length - 1, Math.floor(b * rampa.length)));
    return rampa[i];
  }

  // ---------- Tela do celular ----------
  // A tela é uma grade de células quase de frente para a câmera. Mostra uma
  // tela de bloqueio: ilha e bateria, data, relógio grande em blocos, uma
  // notificação de café com o ícone na cor de destaque, lanterna e câmera,
  // barra de início, e um papel de parede escuro com ondas e um reflexo.
  const DIGITOS = {
    9: ["###", "#.#", "###", "..#", "###"],
    4: ["#.#", "#.#", "###", "..#", "..#"],
    1: [".#.", "##.", ".#.", ".#.", "###"],
    ":": [".", "#", ".", "#", "."],
  };
  const HORA = "9:41";
  let telaCache = { chave: "", grade: [], nc: 0, nr: 0 };

  function tamanhoDaTela() {
    const nc = Math.max(8, Math.round((2 * TELA_LARG * escala * Math.cos(CEL_GIRO)) / celW));
    const nr = Math.max(12, Math.round((2 * TELA_ALT * escala * Math.cos(INCLINACAO - CEL_DEITA)) / celH));
    return { nc, nr };
  }

  function textosDaTela() {
    const pt = (document.documentElement.lang || "pt").startsWith("pt");
    const idioma = pt ? "pt-BR" : "en-US";
    const limpa = (s) => s.replace(/[.,]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
    const hoje = new Date();
    return {
      data: limpa(hoje.toLocaleDateString(idioma, { weekday: "short", day: "numeric", month: "short" })),
      dataCurta: limpa(hoje.toLocaleDateString(idioma, { day: "numeric", month: "short" })),
      aviso: pt ? "CAFÉ PRONTO" : "COFFEE READY",
      detalhe: pt ? "há 2 min" : "2 min ago",
    };
  }

  // Monta a tela de bloqueio numa grade nc x nr: cada célula diz o que é
  // (tipo) e, quando tem, a letra.
  function gradeDaTela(nc, nr) {
    const t = textosDaTela();
    const chave = `${nc}x${nr}|${t.data}|${t.aviso}`;
    if (telaCache.chave === chave) return telaCache;
    const grade = Array.from({ length: nc * nr }, () => ({ tipo: "fundo", ch: null }));
    const por = (l, c, tipo, ch = null) => {
      if (l < 0 || l >= nr || c < 0 || c >= nc) return;
      grade[l * nc + c] = { tipo, ch };
    };
    const escreve = (l, texto, tipo, c0 = Math.floor((nc - texto.length) / 2)) => {
      [...texto].forEach((ch, i) => ch !== " " && por(l, c0 + i, tipo, ch));
    };
    // Ilha com a câmera e a bateria
    const ilha = Math.max(3, Math.round(nc * 0.3));
    const i0 = Math.floor((nc - ilha) / 2);
    for (let c = i0; c < i0 + ilha; c++) por(1, c, "ilha");
    por(1, i0 + ilha - 2, "ilha", "o");
    if (nc >= 14) escreve(1, "[=]", "status", nc - 5);
    // Data e relógio grande
    const lData = Math.max(3, Math.round(nr * 0.11));
    escreve(lData, t.data.length <= nc - 2 ? t.data : t.dataCurta, "data");
    const larguraHora = [...HORA].reduce((s, ch) => s + DIGITOS[ch][0].length + 1, -1);
    const lHora = lData + 2;
    if (larguraHora <= nc - 2) {
      let c = Math.floor((nc - larguraHora) / 2);
      for (const ch of HORA) {
        const d = DIGITOS[ch];
        d.forEach((linha, dl) => [...linha].forEach((on, dc) => on === "#" && por(lHora + dl, c + dc, "hora")));
        c += d[0].length + 1;
      }
    } else {
      escreve(lHora, HORA, "data");
    }
    // Notificação: cartão claro com ícone e duas linhas. Reto: canto
    // arredondado de uma célula vira um dente.
    const lCard = Math.max(lHora + 7, Math.round(nr * 0.46));
    for (let l = lCard; l < lCard + 4; l++) for (let c = 2; c < nc - 2; c++) por(l, c, "cartao");
    for (const [l, c] of [[1, 3], [1, 4], [2, 3], [2, 4]]) por(lCard + l, c, "icone");
    por(lCard + 1, 3, "icone", "c");
    const cTexto = 6;
    escreve(lCard + 1, t.aviso.slice(0, nc - cTexto - 3), "aviso", cTexto);
    escreve(lCard + 2, t.detalhe.slice(0, nc - cTexto - 3), "detalhe", cTexto);
    // Lanterna e câmera nos cantos de baixo, barra de início no meio
    const lBotao = nr - 5;
    for (const c0 of [2, nc - 4]) {
      for (const [l, c] of [[0, 0], [0, 1], [1, 0], [1, 1]]) por(lBotao + l, c0 + c, "botao");
    }
    por(lBotao, 2, "botao", "*");
    por(lBotao, nc - 4, "botao", "o");
    const barra = Math.max(4, Math.round(nc * 0.34));
    for (let c = Math.floor((nc - barra) / 2); c < Math.floor((nc - barra) / 2) + barra; c++) por(nr - 2, c, "barra");
    telaCache = { chave, grade, nc, nr };
    return telaCache;
  }

  // Onde a célula k cai na tela: u de -1 a 1, v de 0 (topo) a 1 (base), e a
  // célula da grade.
  function naTela(k) {
    const [lx, ly] = noCelular(k.x, k.y, k.z);
    const u = lx / TELA_LARG;
    const v = (CEL_MEIO + TELA_ALT - ly) / (2 * TELA_ALT);
    const { nc, nr } = tamanhoDaTela();
    const c = Math.max(0, Math.min(nc - 1, Math.floor(((u + 1) / 2) * nc)));
    const l = Math.max(0, Math.min(nr - 1, Math.floor(v * nr)));
    return { u, v, c, l, nc, nr };
  }

  function pixelDaTela(k, destaque) {
    const { u, v, c, l, nc, nr } = naTela(k);
    const { tipo, ch } = gradeDaTela(nc, nr).grade[l * nc + c];
    // Vidro escuro, um pouco mais claro em cima, com uma faixa de reflexo.
    const reflexo = 0.06 * Math.max(0, 1 - Math.abs(u * 0.7 + v * 1.4 - 0.6) / 0.16);
    const vidro = -0.34 + 0.12 * (1 - v) + reflexo;
    switch (tipo) {
      case "ilha":
        return { b: -0.6, ch: ch || " ", alfa: ch ? 0.5 : 0, corFundo: null, cor: "clara" };
      case "status":
      case "data":
        return { b: vidro, ch, alfa: 0.85, corFundo: null, cor: "clara" };
      case "hora":
        // Bloco claro com textura, como a louça da caneca na luz.
        return { b: 0.95 - v * 0.15, ch: (c + l) % 3 ? ":" : ";", alfa: 0.35, corFundo: null, cor: "letra" };
      case "cartao":
        return { b: 0.12 + reflexo, ch: " ", alfa: 0, corFundo: null };
      case "icone":
        return { b: 0.85, ch: ch || " ", alfa: ch ? 0.9 : 0, corFundo: destaque, cor: "clara" };
      case "aviso":
        return { b: 0.12 + reflexo, ch, alfa: 0.95, corFundo: null, cor: "clara" };
      case "detalhe":
        return { b: 0.12 + reflexo, ch, alfa: 0.6, corFundo: null, cor: "clara" };
      case "botao":
        return { b: 0.05, ch: ch || " ", alfa: ch ? 0.85 : 0, corFundo: null, cor: "clara" };
      case "barra":
        return { b: 0.9, ch: " ", alfa: 0, corFundo: null };
      default: {
        // Papel de parede: um brilho salmão que sobe da base, com os glifos
        // do vapor da caneca, mais denso no miolo.
        const brilho = 1 - Math.hypot(u * 0.75, (v - 1.08) * 1.9);
        if (brilho > 0.12) {
          const g = Math.min(0.999, (brilho - 0.12) / 0.7);
          return { b: vidro + g * 0.08, ch: caractere(RAMPA_VAPOR, g), alfa: 0.3 + g * 0.55, corFundo: null, cor: "destaque" };
        }
        return { b: vidro, ch: " ", alfa: 0, corFundo: null };
      }
    }
  }

  function desenhar() {
    const { tinta, tonsCafe, destaque, claro, tons, letra, letraClara } = cores();
    ctx.clearRect(0, 0, largura, altura);
    ctx.font = `600 ${fonte}px "JetBrains Mono", ui-monospace, monospace`;

    // Vapor (atrás da caneca), rastro do cursor e anéis dos cliques
    vaporDensidade(relogio);
    // No creme a mesma tinta rende menos que no preto: o claro leva mais.
    const alfaVapor = (claro ? 0.85 : 0.7) * (estreito ? 0.85 : 1);
    const aneis = ondas.map((o) => ({ x: o.x, y: o.y, r: (relogio - o.t) * escala * 1.4, a: 1 - (relogio - o.t) / 1.4 }));
    for (let l = 0; l < linhas; l++) {
      const base = l * colunas;
      const y = l * celH + celH / 2;
      for (let c = 0; c < colunas; c++) {
        const i = base + c;
        if (ocupado[i]) continue;
        const x = c * celW + celW / 2;
        const r = rastro[i];
        if (r > 0.06) {
          ctx.globalAlpha = Math.min(1, r) * 0.75;
          ctx.fillStyle = destaque;
          ctx.fillText(caractere(RAMPA_RASTRO, Math.min(0.99, r)), c * celW, l * celH);
          continue;
        }
        let anel = 0;
        for (const o of aneis) {
          const faixa = Math.abs(Math.hypot(x - o.x, y - o.y) - o.r);
          if (faixa < celW * 1.8) anel = Math.max(anel, o.a * (1 - faixa / (celW * 1.8)));
        }
        if (anel > 0.1) {
          ctx.globalAlpha = Math.min(1, anel * 1.1);
          ctx.fillStyle = anel > 0.55 ? destaque : tinta;
          ctx.fillText(anel > 0.55 ? "+" : anel > 0.3 ? ":" : "·", c * celW, l * celH);
          continue;
        }
        // Borda da nuvem com limiar sorteado por célula (sem fileiras retas
        // de pontos) e transparência pela densidade (sem degrau na borda).
        const d = densidade[i] * calma[i];
        if (d < 0.09 + 0.1 * RUIDO[i % RUIDO.length]) continue;
        const forca = Math.min(1, (d - 0.04) / 0.6);
        ctx.globalAlpha = alfaVapor * (0.22 + 0.5 * forca); // névoa leve: o desenho vem das partículas
        ctx.fillStyle = tinta;
        ctx.fillText(caractere(RAMPA_VAPOR, forca * 0.999), c * celW, l * celH);
      }
    }

    // Partículas soltas por cima da névoa, fora da grade: cada gota de vapor
    // é um ponto que deriva, cresce e some, como fumaça de verdade.
    desenharParticulas(tinta, alfaVapor);
    ctx.font = `600 ${fonte}px "JetBrains Mono", ui-monospace, monospace`;

    // Luz: puxada de leve na direção do cursor
    // Sem cursor, a luz passeia devagar: a caneca nunca fica parada.
    let luz = normalizar([LUZ_BASE[0] + Math.sin(relogio * 0.35) * 0.45, LUZ_BASE[1], LUZ_BASE[2] + Math.cos(relogio * 0.27) * 0.2]);
    if (ponteiro.ativo && !calmo.matches) {
      const ox = Math.max(-1, Math.min(1, (ponteiro.x - alvo.x) / (escala * 3)));
      const oy = Math.max(-1, Math.min(1, (ponteiro.y - alvo.y) / (escala * 3)));
      luz = normalizar([LUZ_BASE[0] + ox * 0.6, LUZ_BASE[1] - oy * 0.4, LUZ_BASE[2]]);
    }
    const ver = [-DIR[0], -DIR[1], -DIR[2]];
    const meio = normalizar([luz[0] + ver[0], luz[1] + ver[1], luz[2] + ver[2]]);
    const giro = relogio * 0.35; // a faixa impressa gira devagar
    const tc = tempoFigura();

    for (const k of celulas) {
      const n = k.n;
      const difusa = Math.max(0, n[0] * luz[0] + n[1] * luz[1] + n[2] * luz[2]) * k.sombra;
      const brilho = Math.pow(Math.max(0, n[0] * meio[0] + n[1] * meio[1] + n[2] * meio[2]), 36);
      let b = 0.1 + difusa * 0.72 + brilho * (k.mat === 1 ? 0.9 : 0.35);
      let ch = null;
      let cor = tinta;
      let alfa = 1;
      let corFundo = null;

      const dentro = k.mat === 1 && k.y > Y_CAFE - 0.02 && k.n[0] * k.x + k.n[2] * k.z < 0;
      if (k.mat === 1 && k.n[1] > 0.6 && k.y > 1.22) {
        b = 0.9; // a borda de cima da caneca, clara
      } else if (dentro) {
        b *= 0.55; // a parede de dentro, na sombra da boca
      } else if (k.mat === 1 && figuraNome === "caneca") {
        // Faixa impressa em volta do corpo
        const naParede = Math.abs(comp(k.x, k.z) - R_CORPO) < 0.04;
        if (naParede && k.y > 0.5 && k.y < 0.78) {
          if (k.y > 0.58 && k.y < 0.7) {
            // Uma letra por célula na frente da caneca.
            const passoAng = celW / (R_CORPO * escala);
            const i = Math.floor((k.angulo + giro) / passoAng);
            ch = FAIXA[((i % FAIXA.length) + FAIXA.length) % FAIXA.length];
            if (ch === " ") ch = null;
          } else {
            ch = "=";
          }
          if (ch) {
            cor = destaque;
            alfa = 0.35 + difusa * 0.65;
          }
        }
      } else if (k.mat === 2) {
        // Café com espuma girando; a colher acelera o redemoinho
        const r = comp(k.x, k.z) / R_DENTRO;
        const a = Math.atan2(k.z, k.x);
        const espuma = 0.5 + 0.5 * Math.sin(a * 3 + r * 9 - faseCafe);
        // Braços de espuma: "~" na crista, "-" e "." caindo para o café escuro.
        if (espuma > 0.55) {
          ch = espuma > 0.85 ? "~" : espuma > 0.7 ? "-" : ".";
          alfa = 0.3 + espuma * 0.45;
        } else {
          ch = r > 0.75 ? "." : " ";
          alfa = 0.3;
        }
        // Sem espuma: só o café escuro, sem letra.
        if (ch === " ") alfa = 0;
      } else if (k.mat === 4) {
        const p = pixelDaTela(k, destaque);
        ({ b, ch, alfa, corFundo } = p);
        // Letras claras sobre o vidro escuro; salmão nas ondas; escuras nos
        // blocos claros do relógio.
        if (p.cor === "clara") cor = letraClara;
        else if (p.cor === "destaque") cor = destaque;
        else if (p.cor === "letra") cor = letra;
      } else if (k.mat === 6) {
        // Moldura de alumínio: a mesma luz da louça, um tom abaixo, e o brilho
        // correndo pelas bordas arredondadas.
        b = 0.02 + difusa * 0.62 + brilho * 0.9;
      } else if (k.mat === 5) {
        // Café: escuro no miolo, crema clara na borda, um reflexo da luz que
        // passeia por cima e ondinhas saindo da boca da caneca. Dentro da
        // caneca, só o café escuro.
        const naMesa = k.y < 0.02;
        const fundo = naMesa ? Math.min(1, -pocaNoPlano(k.x, k.z, crescePoca(tc)) / 0.22) : 1;
        let nivel = naMesa ? 0.62 - Math.max(0, fundo) * 0.44 : 0.12;
        const rx = (k.x - (POCA.x + 0.1 + luz[0] * 0.2)) / 0.3;
        const rz = (k.z - (POCA.z + 0.18)) / 0.09;
        const reflexo = naMesa ? Math.max(0, 1 - rx * rx - rz * rz) : 0;
        nivel += reflexo * 0.42;
        corFundo = tonsCafe[Math.round(Math.max(0, Math.min(1, nivel)) * (NIVEIS - 1))];
        const onda = Math.sin(comp(k.x - LABIO.x, k.z - LABIO.z) * 22 - tc * 3.2);
        cor = letraClara;
        ch = " ";
        alfa = 0;
        if (reflexo > 0.3) {
          ch = reflexo > 0.7 ? "=" : "~";
          alfa = 0.3 + reflexo * 0.45;
        } else if (naMesa && fundo > 0.3 && onda > 0.85) {
          ch = "~";
          alfa = 0.16;
        } else if (naMesa && fundo < 0.18) {
          ch = "."; // crema na borda
          alfa = 0.3;
        }
      }

      // Fundo pintado com o tom da luz. No contorno, o fundo acompanha quanto
      // da célula é caneca. O café é o tom mais escuro, com a espuma clara por
      // cima; a faixa impressa fica sobre um tom claro, para o salmão ler.
      let alfaFundo = k.cob < 1 ? k.cob * 0.7 : 1;
      let bFundo = b;
      if (k.mat === 2) {
        bFundo = -0.2;
        if (cor === tinta) cor = letraClara;
      } else if (cor === destaque && k.mat !== 4) {
        bFundo = 0.85; // na tela do celular, as ondas salmão ficam no vidro escuro
      }
      let solido = false;
      if (!ch && k.cob < 1) {
        // Contorno: glifo leve ou cheio conforme quanto da célula é caneca.
        const jogo = k.cob < 0.5 ? CONTORNO : CONTORNO_CHEIO;
        ch = jogo[(k.c * 7 + k.l * 3) % jogo.length];
        alfa = 0.45 + k.cob * 0.5;
      }
      if (!ch) {
        // Letra mais densa na sombra, mais rala na luz, nos dois temas: o
        // volume já vem do fundo pintado.
        ch = caractere(k.mat === 3 ? RAMPA_PIRES : RAMPA, 1 - Math.min(1, b));
        solido = true;
        alfa = 0.6; // textura discreta: quem desenha o volume é o fundo
      }
      // No celular a caneca fica abaixo dos botões, longe do texto: um pouco
      // mais suave que no desktop, e some de leve se encostar no texto.
      if (estreito) {
        const fraco = calma[k.l * colunas + k.c];
        alfa *= 0.75 * fraco;
        alfaFundo *= 0.6 * fraco;
      }
      const x = k.c * celW;
      const y = k.l * celH;
      if (alfaFundo > 0.01) {
        ctx.globalAlpha = alfaFundo;
        ctx.fillStyle = corFundo || tom(tons, bFundo);
        // Meio pixel a mais de cada lado: sem frestas entre as células.
        ctx.fillRect(x - 0.25, y - 0.25, celW + 0.5, celH + 0.5);
      }
      ctx.globalAlpha = alfa;
      // Sobre o fundo pintado, letra escura; o resto (faixa, espuma,
      // contorno) mantém a própria cor.
      ctx.fillStyle = solido && cor === tinta ? letra : cor;
      ctx.fillText(ch, x, y);
    }
    if (figuraNome === "derramada") desenharFiletes(tonsCafe, letraClara, tc);
    ctx.globalAlpha = 1;
  }

  // ---------- Café que escorre ----------
  // Três filetes nascem na beira da frente da poça, um depois do outro, e
  // descem até a base do topo. São feitos das mesmas células da caneca e da
  // poça: uma coluna de fundo cor de café, com letras claras que descem
  // (o líquido correndo) e uma gota "o" na ponta enquanto cai. Na base do
  // topo, o resto da página (easterEggs.js) os continua no mesmo grid, com as
  // mesmas cores, e espalha marcas de caneca.
  const FILETES = [-0.42, 0.04, 0.34]; // onde, ao longo da poça (fração do raio)
  const CORRE = ["|", ":", "|", "'", "|", "."]; // letras que descem pelo fio
  let cafeAvisado = false;
  const sobe = (k) => 1 - Math.pow(1 - k, 2.2); // corre rápido e desacelera

  // Onde a beira da frente da poça cheia cruza x (no mundo).
  function beiraDaPoca(x) {
    let z = POCA.z;
    while (z > POCA.z - 1.5 && pocaNoPlano(x, z, 1) < 0) z -= 0.01;
    return z;
  }

  function filetes(t) {
    return FILETES.map((f, i) => {
      const x = POCA.x + f * POCA.raio;
      const inicio = paraTela(x, 0, beiraDaPoca(x) + 0.03);
      const c = Math.floor(inicio.x / celW);
      const k = Math.max(0, Math.min(1, (t - 1.2 - i * 0.35) / 1.6));
      const y1 = inicio.y + (altura - inicio.y) * sobe(k);
      return { i, c, x: (c + 0.5) * celW, y0: inicio.y, y1, chegou: k >= 1 };
    });
  }

  // Tons do fio: o café da poça, um pouco mais claro na gota. A linha muda o
  // tom de leve, como o líquido mais grosso ou mais fino.
  const nivelDoFio = (l, i) => 0.16 + 0.05 * Math.sin(l * 1.3 + i * 2.1);
  const corDoFio = (tonsCafe, nivel) => tonsCafe[Math.round(Math.max(0, Math.min(1, nivel)) * (NIVEIS - 1))];
  const letraDoFio = (l, i, t) => CORRE[(((l - Math.floor(t * 7) + i * 2) % CORRE.length) + CORRE.length) % CORRE.length];

  function desenharFiletes(tonsCafe, letraClara, t) {
    const forca = estreito ? 0.6 : 1;
    for (const f of filetes(t)) {
      if (f.y1 <= f.y0 + 1) continue;
      const x = f.c * celW;
      // Começa duas linhas acima, dentro da poça: sem fresta entre os dois.
      const l0 = Math.floor(f.y0 / celH) - 2;
      const l1 = Math.floor((f.y1 - 0.01) / celH);
      for (let l = l0; l <= l1; l++) {
        const ponta = l === l1 && !f.chegou;
        // Ao sair da poça o fio é mais largo: células meio cobertas dos lados.
        if (l - l0 >= 1 && l - l0 <= 2) {
          ctx.globalAlpha = forca * (l - l0 === 1 ? 0.55 : 0.3);
          ctx.fillStyle = corDoFio(tonsCafe, nivelDoFio(l, f.i));
          ctx.fillRect(x - celW, l * celH, celW, celH);
          ctx.fillRect(x + celW, l * celH, celW, celH);
        }
        // A gota é meio transparente: fica redonda, não um bloco.
        ctx.globalAlpha = forca * (ponta ? 0.75 : 1);
        ctx.fillStyle = corDoFio(tonsCafe, ponta ? 0.3 : nivelDoFio(l, f.i));
        ctx.fillRect(x - 0.25, l * celH - 0.25, celW + 0.5, celH + 0.5);
        ctx.globalAlpha = forca * (ponta ? 0.7 : 0.38);
        ctx.fillStyle = letraClara;
        ctx.fillText(ponta ? "o" : letraDoFio(l, f.i, calmo.matches ? 0 : t), x, l * celH);
      }
    }
  }

  // Avisa a página onde os filetes saem do topo, em px do documento, com o
  // grid (célula e fonte) e as cores, para ela continuar igual.
  function avisarCafe() {
    cafeAvisado = true;
    const r = canvas.getBoundingClientRect();
    const { tonsCafe, letraClara } = cores();
    const pontos = filetes(tempoFigura()).map((f) => ({
      x: r.left + window.scrollX + f.c * celW,
      y: r.top + window.scrollY + altura,
      i: f.i,
    }));
    const tons = Array.from({ length: 24 }, (_, l) => corDoFio(tonsCafe, nivelDoFio(l, 0)));
    document.dispatchEvent(new CustomEvent("cafe-derramado", {
      detail: {
        pontos,
        celula: { w: celW, h: celH, fonte },
        tons,
        ponta: corDoFio(tonsCafe, 0.3),
        letra: letraClara,
        forca: estreito ? 0.6 : 1,
        cor: corDoFio(tonsCafe, 0.16),
      },
    }));
  }

  function passo(agora) {
    quadro = requestAnimationFrame(passo);
    if (agora - ultimo < 1000 / FPS) return;
    const dt = Math.min((agora - (ultimo || agora)) / 1000, 0.05);
    ultimo = agora;
    relogio += dt;
    mexida = Math.max(0, mexida - dt * 0.6);
    // Acumula a fase: mudar a velocidade não pode fazer o café pular nem
    // girar ao contrário enquanto a colher perde força.
    faseCafe += dt * (2.4 + mexida * 9);
    if (ponteiro.ativo && agora - ponteiro.t > 120) {
      ponteiro.vx *= 0.8;
      ponteiro.vy *= 0.8;
    }
    // A poça cresce: refaz a geometria de tempos em tempos.
    if (figuraNome === "derramada" && agora > refazerEm && tempoFigura() < 3) {
      refazerEm = agora + 140;
      construir();
    }
    const apaga = Math.exp(-dt * 1.6);
    for (let i = 0; i < rastro.length; i++) if (rastro[i]) rastro[i] = rastro[i] > 0.02 ? rastro[i] * apaga : 0;
    ondas = ondas.filter((o) => relogio - o.t < 1.4);
    vaporPasso(dt, relogio);
    desenhar();
    if (figuraNome === "derramada" && !cafeAvisado && filetes(tempoFigura()).every((f) => f.chegou)) avisarCafe();
  }

  function iniciar() {
    cancelAnimationFrame(quadro);
    quadro = 0;
    if (!largura) return; // ainda não mediu (a fonte está carregando)
    if (calmo.matches) {
      // Quadro parado: o vapor é simulado por alguns segundos antes.
      particulas = [];
      relogio = 2;
      sorteio = comSemente(7);
      for (let i = 0; i < 120; i++) {
        relogio += 1 / 30;
        vaporPasso(1 / 30, relogio);
      }
      sorteio = Math.random;
      desenhar();
      return;
    }
    ultimo = 0;
    if (visivel) quadro = requestAnimationFrame(passo);
  }

  // ---------- Interação ----------
  function interativo(alvoEvento) {
    return !(alvoEvento && alvoEvento.closest && alvoEvento.closest("a, button, input, textarea, select, label"));
  }

  function posicao(e) {
    const r = hero.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, dentro: e.clientY >= r.top && e.clientY <= r.bottom };
  }

  // Acende as células ao longo do caminho do cursor.
  function marcarRastro(x0, y0, x1, y1) {
    if (!rastro.length) return;
    const passos = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (celW * 0.8)));
    for (let s = 0; s <= passos; s++) {
      const x = x0 + ((x1 - x0) * s) / passos;
      const y = y0 + ((y1 - y0) * s) / passos;
      const c = Math.floor(x / celW);
      const l = Math.floor(y / celH);
      for (let dl = -1; dl <= 1; dl++) {
        for (let dc = -1; dc <= 1; dc++) {
          const cc = c + dc;
          const ll = l + dl;
          if (cc < 0 || ll < 0 || cc >= colunas || ll >= linhas) continue;
          const i = ll * colunas + cc;
          rastro[i] = Math.max(rastro[i], dl === 0 && dc === 0 ? 1 : 0.55);
        }
      }
    }
  }

  window.addEventListener(
    "pointermove",
    (e) => {
      if (calmo.matches) return;
      const p = posicao(e);
      const dt = Math.max(16, e.timeStamp - ponteiro.t);
      if (ponteiro.ativo) {
        ponteiro.vx = ponteiro.vx * 0.5 + ((p.x - ponteiro.x) / dt) * 500;
        ponteiro.vy = ponteiro.vy * 0.5 + ((p.y - ponteiro.y) / dt) * 500;
        if (p.dentro) marcarRastro(ponteiro.x, ponteiro.y, p.x, p.y);
      } else {
        ponteiro.vx = 0;
        ponteiro.vy = 0;
      }
      ponteiro.x = p.x;
      ponteiro.y = p.y;
      ponteiro.t = e.timeStamp;
      ponteiro.ativo = p.dentro;
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (calmo.matches || !interativo(e.target)) return;
      const p = posicao(e);
      if (!p.dentro) return;
      ponteiro.x = p.x;
      ponteiro.y = p.y;
      ponteiro.ativo = true;
      // Clique no café: mexe a espuma e solta uma baforada.
      const dx = (p.x - boca.centro.x) / boca.rx;
      const dy = (p.y - boca.centro.y) / boca.ry;
      if (dx * dx + dy * dy < 1.6 && figuraNome === "caneca") {
        mexida = 1.5;
        for (let i = 0; i < 60; i++) particulas.push(nova());
        return;
      }
      // Em qualquer outro lugar do topo: uma onda se abre no vapor.
      ondas.push({ x: p.x, y: p.y, t: relogio });
      if (ondas.length > 3) ondas.shift();
      ponteiro.soprando = true;
    },
    { passive: true }
  );
  // ---------- Segurar a figura ----------
  // Tocar ou clicar e segurar a caneca (ou o celular) por um instante avisa os
  // easter eggs com o evento "caneca-segurada" no topo. Vale com dedo e mouse,
  // e também com "reduzir movimento": trocar de figura não é animação.
  const SEGURAR_MS = 650;
  let segurando = null; // { x, y, id, timer }

  function naFigura(x, y) {
    const c = Math.floor(x / celW);
    const l = Math.floor(y / celH);
    // Uma célula de folga em volta: o dedo é maior que a letra.
    for (let dl = -1; dl <= 1; dl++) {
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc;
        const ll = l + dl;
        if (cc >= 0 && ll >= 0 && cc < colunas && ll < linhas && ocupado[ll * colunas + cc]) return true;
      }
    }
    return false;
  }

  function largarFigura() {
    if (!segurando) return;
    clearTimeout(segurando.timer);
    segurando = null;
  }

  function figuraSegurada() {
    largarFigura();
    ponteiro.soprando = false;
    hero.dispatchEvent(new CustomEvent("caneca-segurada", { bubbles: true }));
    navigator.vibrate?.(30);
  }

  window.addEventListener(
    "pointerdown",
    (e) => {
      largarFigura();
      if (e.button > 0 || !interativo(e.target)) return;
      const p = posicao(e);
      if (!p.dentro || !naFigura(p.x, p.y)) return;
      segurando = { x: p.x, y: p.y, id: e.pointerId, timer: setTimeout(figuraSegurada, SEGURAR_MS) };
    },
    { passive: true }
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!segurando || e.pointerId !== segurando.id) return;
      const p = posicao(e);
      // Arrastou: é rolagem ou rastro, não um "segurar".
      if (Math.hypot(p.x - segurando.x, p.y - segurando.y) > 12) largarFigura();
    },
    { passive: true }
  );
  window.addEventListener("pointerup", largarFigura, { passive: true });
  window.addEventListener("pointercancel", largarFigura, { passive: true });
  // No celular, segurar abriria o menu de contexto: em cima da figura, o
  // próprio menu vira o sinal de que a pessoa segurou.
  hero.addEventListener("contextmenu", (e) => {
    const p = posicao(e);
    if (!naFigura(p.x, p.y)) return;
    e.preventDefault();
    if (segurando) figuraSegurada();
  });

  const pararSopro = () => (ponteiro.soprando = false);
  window.addEventListener("pointerup", pararSopro, { passive: true });
  window.addEventListener("pointercancel", pararSopro, { passive: true });
  hero.addEventListener("pointerleave", () => {
    ponteiro.ativo = false;
    ponteiro.soprando = false;
  });

  // Nada é desenhado antes da fonte ASCII chegar (ou falhar): com a fonte
  // reserva a caneca sairia diferente e seria redesenhada logo depois, um
  // pulo à toa. Os avisos de tamanho e de visibilidade que chegam antes
  // esperam por ela.
  let pronto = false;

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entrada]) => {
      visivel = entrada.isIntersecting;
      if (visivel) {
        if (pronto) iniciar();
      } else {
        cancelAnimationFrame(quadro);
        quadro = 0;
      }
    }).observe(hero);
  }

  let espera = 0;
  const remedir = () => {
    if (!pronto) return;
    clearTimeout(espera);
    espera = setTimeout(() => {
      medir();
      iniciar();
    }, 120);
  };
  if ("ResizeObserver" in window) {
    // O topo e também o texto: a caneca se posiciona pelo texto e pelos
    // botões, que mudam de altura sem o topo mudar (a palavra do Decifrar
    // indo para a linha de baixo, a fonte do site chegando).
    const observador = new ResizeObserver(remedir);
    observador.observe(hero);
    const texto = hero.querySelector(".conteudo-inicio");
    if (texto) observador.observe(texto);
  } else window.addEventListener("resize", remedir);
  calmo.addEventListener?.("change", iniciar);
  document.addEventListener("tema", () => largura && iniciar());

  // E nem antes de os outros scripts do topo rodarem: o Decifrar, no
  // DOMContentLoaded, pode jogar a palavra para a linha de baixo e descer os
  // botões. O setTimeout passa depois de todos os ouvintes desse evento.
  const domPronto = new Promise((resolver) => {
    const depois = () => setTimeout(resolver, 0);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", depois, { once: true });
    else depois();
  });
  const fonteAscii = (document.fonts ? document.fonts.load(`11px "JetBrains Mono"`) : Promise.resolve()).catch(() => {});

  Promise.all([fonteAscii, domPronto])
    .then(() => {
      pronto = true;
      medir();
      iniciar();
    });

  // Para os easter eggs trocarem a figura.
  window.asciiHero = {
    usar(nome) {
      if (!cenas[nome]) return;
      figuraNome = nome;
      trocaEm = performance.now();
      cafeAvisado = false;
      // Com "reduzir movimento" não há animação: o café já aparece todo
      // derramado, e a página recebe o aviso na hora.
      if (nome === "derramada" && calmo.matches) trocaEm -= 10000;
      if (largura) {
        construir();
        iniciar();
        if (nome === "derramada" && calmo.matches) avisarCafe();
      }
    },
    get figura() {
      return figuraNome;
    },
    // Estado visível, para os testes.
    get rastro() {
      let n = 0;
      for (const v of rastro) if (v > 0.06) n++;
      return n;
    },
    get ondas() {
      return ondas.length;
    },
    get particulas() {
      return particulasNaTela;
    },
    // Onde está o café na tela (para os testes).
    get boca() {
      return { x: boca.centro.x, y: boca.centro.y, rx: boca.rx, ry: boca.ry };
    },
    // Caixa das células que a figura cobre, em px do topo (para os testes).
    get caixa() {
      let c0 = Infinity, c1 = -1, l0 = Infinity, l1 = -1;
      for (let l = 0; l < linhas; l++) {
        for (let c = 0; c < colunas; c++) {
          if (!ocupado[l * colunas + c]) continue;
          if (c < c0) c0 = c;
          if (c > c1) c1 = c;
          if (l < l0) l0 = l;
          if (l > l1) l1 = l;
        }
      }
      if (c1 < 0) return null;
      return { esquerda: c0 * celW, direita: (c1 + 1) * celW, topo: l0 * celH, base: (l1 + 1) * celH, escala, alvo: { ...alvo } };
    },
    // Do que a figura é feita: células por material, quantas são apps na cor
    // de destaque e, na tela do celular, quantas são de cada parte (hora,
    // aviso, data...), para os testes.
    get materiais() {
      const nomes = { 1: "louca", 2: "cafe", 3: "pires", 4: "tela", 5: "poca", 6: "corpo" };
      const conta = { apps: 0 };
      for (const k of celulas) {
        conta[nomes[k.mat]] = (conta[nomes[k.mat]] || 0) + 1;
        if (k.mat !== 4) continue;
        if (pixelDaTela(k, "x").corFundo) conta.apps++;
        const { c, l, nc, nr } = naTela(k);
        const { tipo } = gradeDaTela(nc, nr).grade[l * nc + c];
        conta[tipo] = (conta[tipo] || 0) + 1;
      }
      return conta;
    },
    // Em quantas linhas de caracteres o aviso da tela do celular cai: com o
    // celular de frente, uma só (para os testes).
    get linhasDoAviso() {
      const linhasUsadas = new Set();
      for (const k of celulas) {
        if (k.mat !== 4) continue;
        const { c, l, nc, nr } = naTela(k);
        if (gradeDaTela(nc, nr).grade[l * nc + c].tipo === "aviso") linhasUsadas.add(k.l);
      }
      return linhasUsadas.size;
    },
    // De onde os filetes de café saem do topo, em px da janela (para os testes).
    get filetes() {
      if (figuraNome !== "derramada") return [];
      const r = canvas.getBoundingClientRect();
      return filetes(tempoFigura()).map((f) => ({
        x: r.left + f.x, // meio da coluna do fio
        y: r.top + f.y1,
        chegou: f.chegou,
      }));
    },
  };
})();
