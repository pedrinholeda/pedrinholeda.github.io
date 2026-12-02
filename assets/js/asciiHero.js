// Fundo do topo: uma caneca de café desenhada em caracteres, com vapor que
// sobe e desvia do cursor. Perto do ponteiro, glifos acendem e se apagam.
// É decoração: canvas sem cliques, pausado fora da tela e parado (um quadro
// só) com "reduzir movimento".
(function () {
  const canvas = document.getElementById("ascii-hero");
  if (!canvas) return;
  const hero = canvas.parentElement;
  const ctx = canvas.getContext("2d");
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");

  const RAMPA = " .:-=+*#%@"; // do mais claro ao mais denso
  const GLIFOS = "01{}<>/\\=+*#$%&?!";
  // A tinta vem do tema (--fg), lida a cada quadro.
  const tinta = () => getComputedStyle(document.documentElement).getPropertyValue("--fg").trim() || "#e4e4df";
  const CORES_GLIFO = ["#ff4f5e", "--fg", "#9c9d9d"];
  const FPS = 30;

  let fonte = 13;
  let celW = 8;
  let celH = 15;
  let colunas = 0;
  let linhas = 0;
  let largura = 0;
  let altura = 0;
  let alfa = { vapor: 0.26, figura: 0.6 };
  let caneca = null; // geometria em px, recalculada no resize
  let ponteiro = { x: -1e4, y: -1e4, ativo: false };
  let rastro = []; // glifos acesos pelo ponteiro
  let visivel = true;
  let quadro = 0;
  let ultimoDesenho = 0;
  let inicio = performance.now();

  // Figuras. Todas usam a mesma geometria (a da caneca) e dizem o brilho
  // (0 a 1) de cada ponto; t é o tempo, em segundos, desde a troca.
  // "vapor: false" desliga o vapor; "margem" alarga a área desenhada.
  const geometriaCaneca = (w, h, mobile) => {
    const altura = mobile ? Math.min(h * 0.11, 90) : Math.min(h * 0.2, 170);
    const largura = altura * 0.82;
    const cx = w - largura - (mobile ? 12 : 50);
    const base = h - (mobile ? 22 : 48);
    return { cx, base, largura, altura, topo: base - altura };
  };

  const figuras = {
    caneca: {
      // No desktop, canto inferior direito da parte visível; no celular,
      // abaixo dos botões, no fim da seção.
      geometria: geometriaCaneca,
      brilho(px, py, g) {
        const meia = g.largura / 2;
        const dx = px - g.cx;
        // Pires: elipse achatada na base
        const pires = ((dx / (meia * 1.55)) ** 2 + ((py - g.base) / (g.altura * 0.07)) ** 2);
        if (pires < 1) return 0.55 + 0.25 * (1 - pires);
        // Corpo: cilindro levemente afunilado, iluminado pela esquerda
        if (py >= g.topo && py <= g.base - g.altura * 0.04) {
          const t = (py - g.topo) / g.altura;
          const meiaAqui = meia * (1 - 0.1 * t);
          if (Math.abs(dx) <= meiaAqui) {
            const u = dx / meiaAqui; // -1..1
            const luz = 0.35 + 0.65 * Math.max(0, Math.cos((u + 0.35) * 1.3));
            return Math.min(1, luz);
          }
        }
        // Boca: elipse com o café escuro dentro
        const boca = (dx / meia) ** 2 + ((py - g.topo) / (g.altura * 0.1)) ** 2;
        if (boca < 1) return boca > 0.72 ? 0.9 : 0.12;
        // Alça: anel à direita
        const ax = g.cx + meia * 0.92;
        const ay = g.topo + g.altura * 0.42;
        const d = Math.hypot((px - ax) / 1.15, py - ay);
        const r = g.altura * 0.22;
        if (px > ax && Math.abs(d - r) < g.altura * 0.05) return 0.6;
        return 0;
      },
    },

    // Código Konami: a caneca vira um celular, com ícones na tela.
    celular: {
      vapor: false,
      geometria: geometriaCaneca,
      brilho(px, py, g) {
        const alt = g.altura * 1.15;
        const larg = alt * 0.5;
        const cy = g.base - alt / 2;
        const dx = Math.abs(px - g.cx);
        const dy = Math.abs(py - cy);
        const raio = larg * 0.22;
        const fora = (x, y, meiaL, meiaA, r) =>
          Math.hypot(Math.max(x - (meiaL - r), 0), Math.max(y - (meiaA - r), 0)) > r;
        if (fora(dx, dy, larg / 2, alt / 2, raio)) return 0;
        // A borda de cima e de baixo precisa ter ao menos uma linha da grade.
        const borda = larg * 0.09;
        const bordaY = Math.max(borda, celH * 1.05);
        if (fora(dx, dy, larg / 2 - borda, alt / 2 - bordaY, raio * 0.7)) {
          return px < g.cx ? 0.95 : 0.7; // moldura, com luz da esquerda
        }
        // Ilha no alto da tela
        const ilhaY = cy - alt / 2 + bordaY + alt * 0.04;
        if (dx < larg * 0.14 && Math.abs(py - ilhaY) < alt * 0.018) return 0.8;
        // Grade de ícones 3 x 4
        const telaX = px - (g.cx - larg / 2 + borda);
        const telaY = py - (ilhaY + alt * 0.06);
        const passoX = (larg - borda * 2) / 3;
        const passoY = passoX * 1.05;
        const col = Math.floor(telaX / passoX);
        const lin = Math.floor(telaY / passoY);
        if (telaY > 0 && lin < 4 && col >= 0 && col < 3) {
          const ux = (telaX % passoX) / passoX;
          const uy = (telaY % passoY) / passoY;
          if (ux > 0.2 && ux < 0.8 && uy > 0.15 && uy < 0.75) return 0.45 + ((col + lin) % 3) * 0.12;
        }
        return 0.08; // tela apagada
      },
    },

    // Cinco cliques no logo: a caneca tomba e o café se espalha.
    derramada: {
      vapor: false,
      margem: 2.8,
      geometria: geometriaCaneca,
      brilho(px, py, g, t) {
        const meia = g.largura / 2;
        const yc = g.base - meia; // eixo da caneca deitada
        const xBoca = g.cx - g.altura * 0.45;
        const xFundo = g.cx + g.altura * 0.55;
        // Boca virada para a esquerda: aro claro e o fundo escuro
        const boca = ((px - xBoca) / (g.altura * 0.18)) ** 2 + ((py - yc) / meia) ** 2;
        if (boca < 1) return boca > 0.6 ? 0.95 : 0;
        // Corpo deitado, com luz de cima
        if (px >= xBoca && px <= xFundo && Math.abs(py - yc) <= meia) {
          const u = (py - yc) / meia;
          return Math.min(1, 0.3 + 0.6 * Math.max(0, Math.cos((u + 0.35) * 1.3)));
        }
        // Alça, agora em cima
        const ax = g.cx + g.altura * 0.08;
        const ay = yc - meia * 0.92;
        const d = Math.hypot(px - ax, (py - ay) / 1.15);
        if (py < ay && Math.abs(d - g.altura * 0.22) < g.altura * 0.05) return 0.6;
        // Poça que cresce para a esquerda, com ondinhas
        const tt = Math.max(0, t);
        const rx = Math.min(g.altura * 1.7, g.altura * 0.15 + tt * g.altura * 0.8);
        const ry = Math.max(celH * 0.8, g.altura * 0.04 + Math.min(g.altura * 0.06, tt * g.altura * 0.03));
        const pcx = xBoca - rx * 0.7;
        const poca = ((px - pcx) / rx) ** 2 + ((py - g.base) / ry) ** 2;
        if (poca < 1) return 0.3 + 0.15 * Math.sin(px * 0.15 + tt * 3) + 0.15 * (1 - poca);
        // Fio de café saindo da boca até o chão
        if (Math.abs(px - (xBoca - g.altura * 0.06)) < g.altura * 0.035 && py > yc && py < g.base) return 0.3;
        return 0;
      },
    },
  };
  let trocaEm = performance.now();
  let figura = figuras.caneca;

  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = hero.clientWidth;
    altura = hero.clientHeight;
    const mobile = largura < 700;
    fonte = mobile ? 11 : 13;
    celW = fonte * 0.62;
    celH = fonte * 1.15;
    colunas = Math.ceil(largura / celW);
    linhas = Math.ceil(altura / celH);
    canvas.width = largura * dpr;
    canvas.height = altura * dpr;
    canvas.style.width = `${largura}px`;
    canvas.style.height = `${altura}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = "top";
    alfa = mobile ? { vapor: 0.16, figura: 0.4 } : { vapor: 0.26, figura: 0.6 };
    const visivelAte = mobile ? altura : Math.min(altura, window.innerHeight);
    caneca = figura.geometria(largura, visivelAte, mobile);
  }

  // Vapor: três fiapos que ondulam e se abrem conforme sobem. O ponteiro
  // empurra o vapor para longe de si.
  function vapor(px, py, t, g) {
    const subida = g.topo - py; // 0 na boca, cresce para cima
    if (subida < 0) return 0;
    const alcance = Math.min(g.topo * 0.9, g.altura * 2.2);
    if (subida > alcance) return 0;
    const progresso = subida / alcance;
    let empurrao = 0;
    if (ponteiro.ativo) {
      const dx = px - ponteiro.x;
      const dy = py - ponteiro.y;
      const dist2 = dx * dx + dy * dy;
      empurrao = Math.sign(dx || 1) * 90 * Math.exp(-dist2 / 9000);
    }
    let total = 0;
    for (let i = 0; i < 3; i++) {
      const fase = i * 2.1;
      const centro =
        g.cx +
        (i - 1) * g.largura * 0.22 +
        Math.sin(subida * 0.018 - t * 1.1 + fase) * (10 + progresso * 55) +
        Math.sin(subida * 0.043 + t * 0.7 + fase * 1.7) * 8 * progresso +
        empurrao * progresso;
      const espessura = 7 + progresso * 26;
      const d = (px - centro) / espessura;
      const pulso = 0.75 + 0.25 * Math.sin(t * 2.3 - subida * 0.05 + fase);
      total += Math.exp(-d * d) * pulso;
    }
    const sumico = (1 - progresso) ** 1.6;
    return Math.min(1, total * sumico * 0.85);
  }

  function caractere(b) {
    return RAMPA[Math.min(RAMPA.length - 1, Math.floor(b * RAMPA.length))];
  }

  function desenhar(agora) {
    const t = (agora - inicio) / 1000;
    ctx.clearRect(0, 0, largura, altura);
    ctx.font = `${fonte}px "JetBrains Mono", ui-monospace, monospace`;
    const corTinta = tinta();
    ctx.fillStyle = corTinta;
    const g = caneca;

    // Só percorre a coluna onde estão a caneca e o vapor.
    const margem = figura.margem || 1.8;
    const x0 = Math.max(0, Math.floor((g.cx - g.largura * margem) / celW));
    const x1 = Math.min(colunas, Math.ceil((g.cx + g.largura * 1.8) / celW));
    const tFigura = calmo.matches ? 10 : (agora - trocaEm) / 1000;
    const yFim = Math.min(linhas, Math.ceil((g.base + g.altura * 0.1) / celH));

    ctx.globalAlpha = alfa.vapor;
    for (let r = 0; figura.vapor !== false && r < yFim; r++) {
      const py = r * celH + celH / 2;
      if (py > g.topo) break;
      for (let c = x0; c < x1; c++) {
        const px = c * celW + celW / 2;
        const b = vapor(px, py, t, g);
        if (b > 0.08) ctx.fillText(caractere(b), c * celW, r * celH);
      }
    }

    ctx.globalAlpha = alfa.figura;
    const yIni = Math.max(0, Math.floor((g.topo - g.altura * 0.25) / celH));
    for (let r = yIni; r < yFim; r++) {
      const py = r * celH + celH / 2;
      for (let c = x0; c < x1; c++) {
        const px = c * celW + celW / 2;
        const b = figura.brilho(px, py, g, tFigura);
        if (b > 0) ctx.fillText(caractere(b), c * celW, r * celH);
      }
    }

    // Glifos acesos pelo ponteiro
    for (let i = rastro.length - 1; i >= 0; i--) {
      const g2 = rastro[i];
      const vida = 1 - (agora - g2.nasceu) / 900;
      if (vida <= 0) {
        rastro.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = vida * 0.9;
      ctx.fillStyle = g2.cor === "--fg" ? corTinta : g2.cor;
      ctx.fillText(g2.char, g2.c * celW, g2.r * celH);
    }
    ctx.globalAlpha = 1;
  }

  function laco(agora) {
    quadro = requestAnimationFrame(laco);
    if (agora - ultimoDesenho < 1000 / FPS) return;
    ultimoDesenho = agora;
    desenhar(agora);
  }

  function iniciar() {
    cancelAnimationFrame(quadro);
    if (!caneca) return; // ainda não mediu (a fonte está carregando)
    if (calmo.matches) {
      // Um quadro estático, sem rastro nem movimento.
      desenhar(inicio + 4000);
      return;
    }
    if (visivel) quadro = requestAnimationFrame(laco);
  }

  function acender(x, y) {
    const c = Math.floor(x / celW);
    const r = Math.floor(y / celH);
    for (let k = 0; k < 2; k++) {
      rastro.push({
        c: c + Math.round((Math.random() - 0.5) * 4),
        r: r + Math.round((Math.random() - 0.5) * 2),
        char: GLIFOS[(Math.random() * GLIFOS.length) | 0],
        cor: CORES_GLIFO[(Math.random() * CORES_GLIFO.length) | 0],
        nasceu: performance.now(),
      });
    }
    if (rastro.length > 120) rastro.splice(0, rastro.length - 120);
  }

  function aoMover(e) {
    if (calmo.matches) return;
    const box = hero.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    ponteiro = { x, y, ativo: y >= 0 && y <= box.height };
    if (ponteiro.ativo) acender(x, y);
  }

  window.addEventListener("pointermove", aoMover, { passive: true });
  window.addEventListener("pointerdown", aoMover, { passive: true });
  hero.addEventListener("pointerleave", () => (ponteiro.ativo = false));

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entrada]) => {
      visivel = entrada.isIntersecting;
      if (visivel) iniciar();
      else cancelAnimationFrame(quadro);
    }).observe(hero);
  }

  let espera = 0;
  const remedir = () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      medir();
      iniciar();
    }, 100);
  };
  if ("ResizeObserver" in window) new ResizeObserver(remedir).observe(hero);
  else window.addEventListener("resize", remedir);
  calmo.addEventListener?.("change", iniciar);
  document.addEventListener("tema", () => caneca && iniciar());

  // Fonte mono carregada antes do primeiro desenho, para a grade não pular.
  (document.fonts ? document.fonts.load(`13px "JetBrains Mono"`) : Promise.resolve())
    .catch(() => {})
    .then(() => {
      medir();
      iniciar();
    });

  // Para outros scripts (easter eggs) trocarem a figura.
  window.asciiHero = {
    usar(nome) {
      if (!figuras[nome]) return;
      figura = figuras[nome];
      trocaEm = performance.now();
      if (caneca) {
        medir();
        iniciar();
      }
    },
    get figura() {
      return Object.keys(figuras).find((nome) => figuras[nome] === figura);
    },
  };
})();
