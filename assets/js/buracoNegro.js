// Página 404: um buraco negro em caracteres. O disco gira, a luz de trás
// aparece curvada por cima do horizonte e palavras do portfólio (e o
// endereço que não existe) espiralam até sumir, esticando no caminho.
// Clicar no centro faz ele devolver tudo de uma vez.
(function () {
  // ---------- Textos ----------
  const TEXTOS = {
    pt: {
      titulo: "Esta página caiu num buraco negro.",
      texto: "Nada escapa dele, nem o endereço",
      ponto: ".",
      fato: "página não encontrada",
      voltar: "Voltar para o início",
      documento: "Página não encontrada | Pedro Léda",
    },
    en: {
      titulo: "This page fell into a black hole.",
      texto: "Nothing escapes it, not even the address",
      ponto: ".",
      fato: "page not found",
      voltar: "Back to the home page",
      documento: "Page not found | Pedro Léda",
    },
  };
  const idioma = (navigator.language || "pt").toLowerCase().startsWith("pt") ? "pt" : "en";
  const t = TEXTOS[idioma];
  document.documentElement.lang = idioma === "pt" ? "pt-br" : "en";
  document.title = t.documento;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const chave = el.getAttribute("data-i18n");
    if (t[chave]) el.textContent = t[chave];
  });

  let caminho = "/";
  try {
    caminho = decodeURIComponent(location.pathname);
  } catch {
    caminho = location.pathname;
  }
  if (caminho.length > 40) caminho = caminho.slice(0, 39) + "…";
  const caminhoEl = document.querySelector(".caminho-404");
  if (caminhoEl) caminhoEl.textContent = caminho;

  // ---------- Desenho ----------
  const canvas = document.getElementById("buraco-negro");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");

  const RAMPA = " .,:-=+*#%@";
  const COR_PAPEL = "#e4e4df";
  const COR_ANEL = "#e7fc00";
  const COR_SINAL = "#ff4f5e";
  const INCLINACAO = 3.2; // achatamento do disco visto de lado
  const PALAVRAS = ["React Native", "Flutter", "Swift", "TypeScript", "Pedro Léda", "apps", "45M+", "João Pessoa", "SwiftUI", "deploy"];

  let largura = 0;
  let altura = 0;
  let fonte = 13;
  let celW = 8;
  let celH = 15;
  let cx = 0;
  let cy = 0;
  let rh = 60; // raio do horizonte
  let palavras = [];
  let arroto = 0; // quando o centro devolve as palavras (ms)
  let inicio = performance.now();
  let anterior = 0;
  let quadro = 0;

  function novaPalavra(texto, raio, cor) {
    return {
      texto,
      cor: cor || COR_PAPEL,
      r: raio,
      th: Math.random() * Math.PI * 2,
      alfa: 0,
    };
  }

  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = window.innerWidth;
    altura = window.innerHeight;
    const estreito = largura < 600;
    fonte = estreito ? 11 : 13;
    celW = fonte * 0.62;
    celH = fonte * 1.15;
    canvas.width = largura * dpr;
    canvas.height = altura * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    cx = largura / 2;
    cy = altura * (estreito ? 0.3 : 0.34);
    rh = Math.min(largura * (estreito ? 0.13 : 0.075), altura * 0.11);
    if (!palavras.length) {
      palavras = PALAVRAS.map((p) => novaPalavra(p, rh * (2.5 + Math.random() * 4)));
      // O endereço que não existe começa perto: é o primeiro a cair.
      palavras.push(novaPalavra(caminho, rh * 2.6, COR_SINAL));
    }
  }

  // Brilho de uma célula: disco, luz curvada e anel de fótons.
  function brilho(px, py, seg) {
    const dx = px - cx;
    const dy = py - cy;
    const rc = Math.hypot(dx, dy);
    let b = 0;
    let anel = false;

    // Disco (elipse), com braços em espiral girando.
    const de = Math.hypot(dx, dy * INCLINACAO);
    const r0 = rh * 1.35;
    const r1 = rh * 5.2;
    if (de > r0 && de < r1) {
      const u = (de - r0) / (r1 - r0);
      const th = Math.atan2(dy * INCLINACAO, dx);
      const bracos = 0.6 + 0.4 * Math.sin(th * 3 + Math.log(de) * 7 - seg * 1.6);
      const disco = (1 - u) ** 1.4 * bracos * (dy > 0 ? 1.15 : 0.85);
      // A metade de trás some atrás do horizonte.
      if (!(dy < 0 && rc < rh)) b = Math.max(b, disco);
    }

    // Luz da parte de trás do disco, curvada por cima e por baixo do horizonte.
    if (rc > rh * 1.02 && rc < rh * 1.55) {
      const perfil = 1 - Math.abs((rc - rh * 1.25) / (rh * 0.3));
      const lado = dy < 0 ? 0.95 : 0.45;
      b = Math.max(b, Math.max(0, perfil) * lado * (0.8 + 0.2 * Math.sin(seg * 2 + rc * 0.2)));
    }

    // Anel de fótons: fino, logo na borda.
    if (rc >= rh * 0.96 && rc < rh * 1.06) {
      b = Math.max(b, 0.75);
      anel = true;
    }

    // Dentro do horizonte, só a faixa da frente do disco aparece.
    if (rc < rh * 0.96 && !(dy > 0 && de > r0 && de < r1)) return { b: 0, anel: false };
    return { b, anel };
  }

  function caractere(b) {
    return RAMPA[Math.min(RAMPA.length - 1, Math.floor(b * RAMPA.length))];
  }

  function estrelas() {
    // Fundo fixo de pontos, sorteado pela posição.
    ctx.fillStyle = COR_PAPEL;
    ctx.globalAlpha = 0.25;
    for (let r = 0; r * celH < altura; r++) {
      for (let c = 0; c * celW < largura; c++) {
        const h = Math.sin(c * 12.9898 + r * 78.233) * 43758.5453;
        if (h - Math.floor(h) > 0.992) ctx.fillText(".", c * celW + celW / 2, r * celH + celH / 2);
      }
    }
  }

  function desenhar(agora) {
    const seg = (agora - inicio) / 1000;
    const dt = Math.min((agora - (anterior || agora)) / 1000, 0.05);
    anterior = agora;
    ctx.clearRect(0, 0, largura, altura);
    ctx.font = `${fonte}px "JetBrains Mono", ui-monospace, monospace`;
    estrelas();

    // Disco e anel, só na caixa em volta do buraco.
    const raioCaixa = rh * 5.3;
    const c0 = Math.max(0, Math.floor((cx - raioCaixa) / celW));
    const c1 = Math.min(Math.ceil(largura / celW), Math.ceil((cx + raioCaixa) / celW));
    const l0 = Math.max(0, Math.floor((cy - rh * 1.7) / celH));
    const l1 = Math.min(Math.ceil(altura / celH), Math.ceil((cy + rh * 1.7) / celH));
    const flash = Math.max(0, 1 - (agora - arroto) / 600);
    for (let r = l0; r < l1; r++) {
      const py = r * celH + celH / 2;
      for (let c = c0; c < c1; c++) {
        const px = c * celW + celW / 2;
        const { b, anel } = brilho(px, py, seg);
        if (b < 0.06) continue;
        ctx.globalAlpha = Math.min(1, 0.35 + b * 0.65);
        ctx.fillStyle = anel ? (flash > 0 ? COR_SINAL : COR_ANEL) : COR_PAPEL;
        ctx.fillText(caractere(b), px, py);
      }
    }

    // Palavras em espiral, esticando perto do horizonte.
    for (const p of palavras) {
      if (dt > 0) {
        const perto = rh / p.r;
        p.th += dt * 0.9 * (perto * 2.2) ** 1.5;
        p.r -= dt * (6 + 260 * perto * perto);
        p.alfa = Math.min(1, p.alfa + dt * 0.8);
        if (p.r < rh * 1.05) {
          Object.assign(p, novaPalavra(p.texto, rh * (5 + Math.random() * 2), p.cor));
        }
      }
      const estica = 1 + (rh * 1.6 / p.r) ** 2;
      const passo = (celW * 1.15 * estica) / p.r;
      const letras = [...p.texto];
      const some = Math.min(1, (p.r - rh) / (rh * 0.8));
      // Na metade de trás a ordem inverte, para a palavra nunca aparecer espelhada.
      const sentido = Math.sin(p.th) >= 0 ? 1 : -1;
      letras.forEach((letra, i) => {
        const th = p.th - sentido * (i - letras.length / 2) * passo;
        const x = cx + Math.cos(th) * p.r;
        const y = cy + (Math.sin(th) * p.r) / INCLINACAO;
        // Atrás do horizonte, a letra não aparece.
        if (y < cy && Math.hypot(x - cx, y - cy) < rh) return;
        ctx.globalAlpha = Math.max(0, p.alfa * some * 0.9);
        ctx.fillStyle = p.cor;
        ctx.fillText(letra, x, y);
      });
    }
    ctx.globalAlpha = 1;
  }

  function laco(agora) {
    desenhar(agora);
    quadro = requestAnimationFrame(laco);
  }

  function iniciar() {
    cancelAnimationFrame(quadro);
    if (calmo.matches) {
      // Quadro parado: palavras já espalhadas, sem movimento.
      anterior = 0;
      desenhar(inicio + 3000);
      return;
    }
    quadro = requestAnimationFrame(laco);
  }

  // Clique no centro: ele devolve tudo o que engoliu.
  canvas.addEventListener("pointerdown", (e) => {
    if (calmo.matches) return;
    if (Math.hypot(e.clientX - cx, e.clientY - cy) > rh * 1.6) return;
    arroto = performance.now();
    palavras.forEach((p) => {
      p.r = rh * (5 + Math.random() * 3);
      p.alfa = 1;
    });
  });

  let espera = 0;
  window.addEventListener("resize", () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      medir();
      iniciar();
    }, 100);
  });
  calmo.addEventListener?.("change", iniciar);

  (document.fonts ? document.fonts.load(`13px "JetBrains Mono"`) : Promise.resolve())
    .catch(() => {})
    .then(() => {
      medir();
      iniciar();
    });
})();
