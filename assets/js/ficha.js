// Detalhes do rodapé: código de barras, hora local e o palpite do "agora".
(function () {
  // Code 39: cada caractere são 9 elementos alternando barra e espaço,
  // começando por barra; "w" é largo e "n" é estreito.
  const CODE39 = {
    0: "nnnwwnwnn", 1: "wnnwnnnnw", 2: "nnwwnnnnw", 3: "wnwwnnnnn", 4: "nnnwwnnnw",
    5: "wnnwwnnnn", 6: "nnwwwnnnn", 7: "nnnwnnwnw", 8: "wnnwnnwnn", 9: "nnwwnnwnn",
    A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn",
    F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn",
    K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn",
    P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
    U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn",
    Z: "nwwnwnnnn", "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "*": "nwnnwnwnn",
  };
  const ESTREITO = 2;
  const LARGO = 5;

  function desenharBarras(svg) {
    const texto = `*${(svg.dataset.codigo || "").toUpperCase()}*`;
    const ns = "http://www.w3.org/2000/svg";
    let x = 0;
    for (const ch of texto) {
      const padrao = CODE39[ch];
      if (!padrao) continue;
      [...padrao].forEach((el, i) => {
        const largura = el === "w" ? LARGO : ESTREITO;
        if (i % 2 === 0) {
          const barra = document.createElementNS(ns, "rect");
          barra.setAttribute("x", x);
          barra.setAttribute("width", largura);
          barra.setAttribute("height", 1);
          svg.appendChild(barra);
        }
        x += largura;
      });
      x += ESTREITO; // espaço entre caracteres
    }
    svg.setAttribute("viewBox", `0 0 ${x - ESTREITO} 1`);
    svg.setAttribute("preserveAspectRatio", "none");
  }

  document.querySelectorAll(".ficha-barras").forEach(desenharBarras);

  // Hora de João Pessoa (UTC−3, sem horário de verão).
  const horaEl = document.querySelector(".ficha-hora");
  if (horaEl) {
    const formato = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Fortaleza",
      hour: "2-digit",
      minute: "2-digit",
    });
    // Dia da semana e hora em João Pessoa, para o palpite do que o Pedro está fazendo.
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Fortaleza",
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    });
    const status = document.querySelectorAll(".rodape-status");
    const palpite = (agora) => {
      const p = Object.fromEntries(partes.formatToParts(agora).map((x) => [x.type, x.value]));
      const hora = Number(p.hour);
      const util = !["Sat", "Sun"].includes(p.weekday);
      if (hora >= 23 || hora < 7) return "sono";
      if (util && hora >= 8 && hora < 18) return "trabalho";
      return "folga";
    };
    const atualizar = () => {
      const agora = new Date();
      horaEl.textContent = formato.format(agora);
      horaEl.dateTime = agora.toISOString();
      const atual = palpite(agora);
      status.forEach((el) => (el.hidden = el.dataset.status !== atual));
    };
    atualizar();
    setInterval(atualizar, 30000);
  }
})();
