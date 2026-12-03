// Neve de Natal: uma camada sazonal que o visitante liga e desliga.
// Só existe no período abaixo (data local do visitante). Fora dele, o botão
// fica escondido e nenhuma animação é criada.
(function () {
  // Período em que a neve fica disponível (inclusive), em mês/dia locais.
  const PERIODO = { inicio: { mes: 12, dia: 1 }, fim: { mes: 12, dia: 26 } };
  const CHAVE = "neve";
  const FLOCOS = ["*", "·", "+", "*", "·"];

  function dentroDoPeriodo(data) {
    const valor = (mes, dia) => mes * 100 + dia;
    const hoje = valor(data.getMonth() + 1, data.getDate());
    return hoje >= valor(PERIODO.inicio.mes, PERIODO.inicio.dia) &&
      hoje <= valor(PERIODO.fim.mes, PERIODO.fim.dia);
  }

  const botao = document.getElementById("neve-toggle");
  if (!botao || !dentroDoPeriodo(new Date())) return;

  const lerPreferencia = () => {
    try {
      return localStorage.getItem(CHAVE) === "1";
    } catch {
      return false;
    }
  };
  const salvarPreferencia = (ligada) => {
    try {
      localStorage.setItem(CHAVE, ligada ? "1" : "0");
    } catch {
      // Sem armazenamento (aba anônima, por exemplo): vale só nesta visita.
    }
  };

  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
  let canvas = null;
  let ctx = null;
  let flocos = [];
  let quadro = 0;
  let ultimo = 0;
  let largura = 0;
  let altura = 0;

  function novoFloco(noTopo) {
    const tamanho = 9 + Math.random() * 9;
    return {
      x: Math.random() * largura,
      y: noTopo ? -tamanho : Math.random() * altura,
      tamanho,
      queda: 18 + Math.random() * 30 + tamanho * 1.5, // px/s
      fase: Math.random() * Math.PI * 2,
      balanco: 8 + Math.random() * 18,
      alfa: 0.35 + Math.random() * 0.45,
      char: FLOCOS[(Math.random() * FLOCOS.length) | 0],
    };
  }

  function medir() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = window.innerWidth;
    altura = window.innerHeight;
    canvas.width = largura * dpr;
    canvas.height = altura * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Densidade pela área da tela, com teto: leve no celular.
    const total = Math.min(110, Math.round((largura * altura) / 14000) * (calmo.matches ? 0.5 : 1));
    while (flocos.length < total) flocos.push(novoFloco(false));
    flocos.length = total;
  }

  function desenhar(t) {
    const dt = Math.min((t - (ultimo || t)) / 1000, 0.05);
    ultimo = t;
    const ritmo = calmo.matches ? 0.35 : 1;
    ctx.clearRect(0, 0, largura, altura);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--neve").trim() || "#e4e4df";
    for (const f of flocos) {
      f.y += f.queda * ritmo * dt;
      f.fase += dt * 0.8 * ritmo;
      if (f.y > altura + f.tamanho) Object.assign(f, novoFloco(true));
      ctx.globalAlpha = f.alfa;
      ctx.font = `${f.tamanho}px "JetBrains Mono", monospace`;
      ctx.fillText(f.char, f.x + Math.sin(f.fase) * f.balanco, f.y);
    }
    ctx.globalAlpha = 1;
    quadro = requestAnimationFrame(desenhar);
  }

  function ligar() {
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "neve";
      canvas.setAttribute("aria-hidden", "true");
      document.body.appendChild(canvas);
      ctx = canvas.getContext("2d");
      window.addEventListener("resize", medir);
    }
    canvas.hidden = false;
    medir();
    ultimo = 0;
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(desenhar);
  }

  function desligar() {
    cancelAnimationFrame(quadro);
    if (canvas) canvas.hidden = true;
  }

  function aplicar(ligada) {
    botao.setAttribute("aria-pressed", String(ligada));
    if (ligada) ligar();
    else desligar();
  }

  botao.hidden = false;
  botao.addEventListener("click", () => {
    const ligada = botao.getAttribute("aria-pressed") !== "true";
    salvarPreferencia(ligada);
    aplicar(ligada);
  });
  aplicar(lerPreferencia());
})();
