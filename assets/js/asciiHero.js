// Topo: uma caneca de café em 3D desenhada com caracteres, com vapor de
// verdade (partículas) saindo dela.
//
// Como funciona: cada célula da grade de caracteres lança um raio contra uma
// cena modelada com funções de distância (corpo oco, alça, café e pires).
// A geometria é calculada uma vez por tamanho de tela; a cada quadro só se
// refaz a luz, a faixa impressa que gira, a espuma do café e o vapor.
//
// Interações: o cursor arrasta o vapor e puxa a luz; segurar o clique sopra o
// vapor; clicar no café mexe a espuma. É decoração: o canvas não recebe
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
  const CONTORNO = ".',`";
  const RAMPA_VAPOR = " .·:-~=+*";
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
  // 3 pires, 4 tela do celular, 5 poça.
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

  const cenas = {
    caneca(x, y, z) {
      const [d, mat] = canecaEm(x, y, z);
      const p = piresEm(x, y, z);
      return p < d ? [p, 3] : [d, mat];
    },
    celular(x, y, z) {
      const a = -0.38;
      const lx = Math.cos(a) * x - Math.sin(a) * z;
      const lz = Math.sin(a) * x + Math.cos(a) * z;
      const corpo = caixa(lx, y - 0.86, lz, 0.44, 0.84, 0.05, 0.1);
      const p = piresEm(x, y, z);
      if (p < corpo) return [p, 3];
      // A frente (z negativo, virada para a câmera) é tela
      const tela = lz < -0.035 && Math.abs(lx) < 0.38 && Math.abs(y - 0.86) < 0.77;
      return [corpo, tela ? 4 : 1];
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
      // Poça que cresce a partir da boca
      const raio = Math.min(0.7, 0.12 + Math.max(0, t) * 0.4);
      const poca = cilindro(x + 0.55, y + 0.005, z + 0.35, raio, 0.006);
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
    for (let l = l0; l < l1; l++) {
      for (let c = c0; c < c1; c++) {
        const s = (c * celW + celW / 2 - alvo.x) / escala;
        const u = (alvo.y - (l * celH + celH / 2)) / escala;
        // Origem do raio: no plano da câmera, recuada
        const ox = CENTRO[0] + s;
        const oy = CENTRO[1] + u * CIMA[1] - 4 * DIR[1];
        const oz = CENTRO[2] + u * CIMA[2] - 4 * DIR[2];
        let dist = 0;
        let acertou = null;
        for (let i = 0; i < 64 && dist < 8; i++) {
          const x = ox + DIR[0] * dist;
          const y = oy + DIR[1] * dist;
          const z = oz + DIR[2] * dist;
          const [d, mat] = cena(x, y, z, t);
          if (d < 0.0015) {
            acertou = { x, y, z, mat };
            break;
          }
          dist += d * 0.9;
        }
        if (!acertou) continue;
        const { x, y, z, mat } = acertou;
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
          borda: false,
        });
        ocupado[l * colunas + c] = 1;
      }
    }
    // Contorno: células com algum vizinho vazio ganham glifos leves.
    for (const k of celulas) {
      const i = k.l * colunas + k.c;
      k.borda =
        !ocupado[i - 1] || !ocupado[i + 1] || !ocupado[i - colunas] || !ocupado[i + colunas];
    }
    // A boca do café, na tela, para o vapor e para o clique.
    boca = {
      centro: paraTela(0, Y_CAFE, 0),
      rx: R_DENTRO * escala,
      ry: R_DENTRO * escala * SEN,
    };
  }

  // ---------- Medidas ----------
  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = hero.clientWidth;
    altura = hero.clientHeight;
    const estreito = largura < 700;
    fonte = estreito ? 9 : 11;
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

    // O lugar da caneca vem do layout (uma caixa vazia no topo).
    const caixaHero = hero.getBoundingClientRect();
    const r = lugar
      ? lugar.getBoundingClientRect()
      : { left: caixaHero.left + largura * 0.6, top: caixaHero.top + altura * 0.3, width: largura * 0.35, height: altura * 0.5 };
    escala = Math.max(40, Math.min(r.height / 2.3, r.width / 2.35));
    alvo = {
      x: r.left - caixaHero.left + r.width / 2,
      y: r.top - caixaHero.top + r.height * 0.55,
    };
    densidade = new Float32Array(colunas * linhas);
    construir();
    particulas = [];
  }

  // ---------- Cores do tema ----------
  function cores() {
    const css = getComputedStyle(document.documentElement);
    return {
      tinta: css.getPropertyValue("--fg").trim() || "#f6f6f6",
      destaque: css.getPropertyValue("--destaque-texto").trim() || "#ff4f5e",
      claro: document.documentElement.dataset.tema === "claro",
    };
  }

  // ---------- Vapor ----------
  function maxParticulas() {
    return largura < 700 ? 90 : 170;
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
      dura: 3.2 + sorteio() * 2.6,
      semente: sorteio() * 100,
    };
  }

  function vaporPasso(dt, t) {
    if (figuraNome !== "caneca") {
      particulas.length = 0;
      return;
    }
    const total = maxParticulas() * (1 + Math.min(1, mexida) * 0.6);
    const porQuadro = Math.ceil((total / 4) * dt);
    for (let i = 0; i < porQuadro && particulas.length < total; i++) particulas.push(nova());

    const sobe = escala * 0.32; // empuxo, proporcional ao tamanho
    for (let i = particulas.length - 1; i >= 0; i--) {
      const p = particulas[i];
      p.vida -= dt / p.dura;
      if (p.vida <= 0 || p.y < -20) {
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
      const peso = Math.min(1, idade * 5) * p.vida * 0.8; // entra e sai suave
      const espalha = 1 + idade * 2.6; // em células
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
  function caractere(rampa, b) {
    const i = Math.max(0, Math.min(rampa.length - 1, Math.floor(b * rampa.length)));
    return rampa[i];
  }

  function desenhar() {
    const { tinta, destaque, claro } = cores();
    ctx.clearRect(0, 0, largura, altura);
    ctx.font = `600 ${fonte}px "JetBrains Mono", ui-monospace, monospace`;

    // Vapor (atrás da caneca)
    vaporDensidade(relogio);
    ctx.fillStyle = tinta;
    ctx.globalAlpha = claro ? 0.5 : 0.55;
    for (let l = 0; l < linhas; l++) {
      const base = l * colunas;
      for (let c = 0; c < colunas; c++) {
        const d = densidade[base + c];
        if (d < 0.09 || ocupado[base + c]) continue;
        ctx.fillText(caractere(RAMPA_VAPOR, Math.min(1, d * 0.6)), c * celW, l * celH);
      }
    }

    // Luz: puxada de leve na direção do cursor
    let luz = LUZ_BASE;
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

      if (k.mat === 1 && k.n[1] > 0.6 && k.y > 1.22) {
        b = 0.9; // a borda de cima da caneca, clara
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
        if (ch === " ") continue;
      } else if (k.mat === 4) {
        // Tela do celular: grade de ícones
        const fx = (k.x + 0.4) * 5.2;
        const fy = (1.55 - k.y) * 4.6;
        const gx = Math.floor(fx);
        const gy = Math.floor(fy);
        const icone = gy >= 1 && gy <= 5 && fx % 1 > 0.25 && fy % 1 > 0.25;
        b = icone ? 0.45 + ((gx + gy) % 3) * 0.12 : 0.06;
        if (gy === 0 && Math.abs(k.x) < 0.12) b = 0.75; // ilha
      } else if (k.mat === 5) {
        b = 0.22 + 0.12 * Math.sin(k.x * 14 + tc * 3);
      }

      if (!ch && k.borda) {
        ch = CONTORNO[(k.c * 7 + k.l * 3) % CONTORNO.length];
        alfa = 0.85;
      }
      if (!ch) {
        // No tema claro, luz é papel: superfície clara usa menos tinta.
        const nivel = claro ? 0.1 + (1 - Math.min(1, b)) * 0.85 : Math.min(1, b);
        ch = caractere(RAMPA, nivel);
      }
      ctx.globalAlpha = alfa;
      ctx.fillStyle = cor;
      ctx.fillText(ch, k.c * celW, k.l * celH);
    }
    ctx.globalAlpha = 1;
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
    vaporPasso(dt, relogio);
    desenhar();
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

  window.addEventListener(
    "pointermove",
    (e) => {
      if (calmo.matches) return;
      const p = posicao(e);
      const dt = Math.max(16, e.timeStamp - ponteiro.t);
      if (ponteiro.ativo) {
        ponteiro.vx = ponteiro.vx * 0.5 + ((p.x - ponteiro.x) / dt) * 500;
        ponteiro.vy = ponteiro.vy * 0.5 + ((p.y - ponteiro.y) / dt) * 500;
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
      ponteiro.soprando = true;
    },
    { passive: true }
  );
  const pararSopro = () => (ponteiro.soprando = false);
  window.addEventListener("pointerup", pararSopro, { passive: true });
  window.addEventListener("pointercancel", pararSopro, { passive: true });
  hero.addEventListener("pointerleave", () => {
    ponteiro.ativo = false;
    ponteiro.soprando = false;
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entrada]) => {
      visivel = entrada.isIntersecting;
      if (visivel) iniciar();
      else {
        cancelAnimationFrame(quadro);
        quadro = 0;
      }
    }).observe(hero);
  }

  let espera = 0;
  const remedir = () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      medir();
      iniciar();
    }, 120);
  };
  if ("ResizeObserver" in window) new ResizeObserver(remedir).observe(hero);
  else window.addEventListener("resize", remedir);
  calmo.addEventListener?.("change", iniciar);
  document.addEventListener("tema", () => largura && iniciar());

  (document.fonts ? document.fonts.load(`11px "JetBrains Mono"`) : Promise.resolve())
    .catch(() => {})
    .then(() => {
      medir();
      iniciar();
    });

  // Para os easter eggs trocarem a figura.
  window.asciiHero = {
    usar(nome) {
      if (!cenas[nome]) return;
      figuraNome = nome;
      trocaEm = performance.now();
      if (largura) {
        construir();
        iniciar();
      }
    },
    get figura() {
      return figuraNome;
    },
    // Onde está o café na tela (para os testes).
    get boca() {
      return { x: boca.centro.x, y: boca.centro.y, rx: boca.rx, ry: boca.ry };
    },
  };
})();
