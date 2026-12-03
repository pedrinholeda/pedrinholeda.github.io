// Botão "voltar ao topo" em forma de estilingue.
// Aparece só quando faz sentido: depois do topo, quando a pessoa começa a
// subir a página ou chega perto do fim. Clique e teclado levam ao topo como
// sempre; puxar o botão estica o elástico e, ao soltar, ele é
// lançado para cima e a página vai junto, mais rápido quanto mais esticou.
document.addEventListener("DOMContentLoaded", function () {
  const botao = document.getElementById("backToTop");
  if (!botao) return;
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");

  const PUXAO_MAX = 90; // px
  const PUXAO_MIN = 28; // abaixo disso, soltar só devolve o botão

  // ---------- Quando aparecer ----------
  let ultimoY = window.scrollY;
  let descida = 0;
  let visivel = false;
  let lancando = false;

  function mostrar(sim) {
    if (sim === visivel) return;
    visivel = sim;
    botao.classList.toggle("visivel", sim);
  }

  function avaliar() {
    const y = window.scrollY;
    const delta = y - ultimoY;
    ultimoY = y;
    if (lancando || focado) return;
    const passouTopo = y > window.innerHeight * 0.9;
    const pertoDoFim =
      y + window.innerHeight > document.documentElement.scrollHeight - window.innerHeight * 1.2;
    if (!passouTopo) return mostrar(false);
    if (pertoDoFim) return mostrar(true);
    if (delta < -2) {
      descida = 0;
      mostrar(true);
    } else if (delta > 0) {
      // Descendo de novo: some depois de um trecho, para não ficar no caminho.
      descida += delta;
      if (descida > 160) mostrar(false);
    }
  }

  let agendado = false;
  document.addEventListener(
    "scroll",
    () => {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(() => {
        avaliar();
        agendado = false;
      });
    },
    { passive: true }
  );
  // Foco de teclado nunca deixa o botão sumir debaixo do cursor.
  let focado = false;
  botao.addEventListener("focus", () => {
    focado = true;
    mostrar(true);
  });
  botao.addEventListener("blur", () => {
    focado = false;
    avaliar();
  });
  avaliar();

  // ---------- Elástico ----------
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "estilingue");
  svg.setAttribute("aria-hidden", "true");
  const forquilha = document.createElementNS(ns, "path");
  forquilha.setAttribute("class", "estilingue-forquilha");
  const elastico = document.createElementNS(ns, "path");
  elastico.setAttribute("class", "estilingue-elastico");
  svg.append(forquilha, elastico);
  document.body.appendChild(svg);

  let puxao = null;
  let suprimirClique = false;

  function centroRepouso() {
    // Posição do botão sem o deslocamento do arrasto.
    const r = botao.getBoundingClientRect();
    const dx = puxao ? puxao.dx : 0;
    const dy = puxao ? puxao.dy : 0;
    return { x: r.left + r.width / 2 - dx, y: r.top + r.height / 2 - dy };
  }

  function desenharElastico(dx, dy) {
    const c = puxao.centro;
    const abre = 30;
    const topoY = c.y - 34;
    const pontaE = { x: c.x - abre, y: topoY };
    const pontaD = { x: c.x + abre, y: topoY };
    forquilha.setAttribute(
      "d",
      `M ${pontaE.x} ${topoY} L ${c.x} ${c.y + 6} L ${pontaD.x} ${topoY} M ${c.x} ${c.y + 6} L ${c.x} ${c.y + 40}`
    );
    // O elástico abraça o botão pelo lado de trás do puxão.
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const sx = c.x + dx + ux * 22;
    const sy = c.y + dy + uy * 22;
    const px = -uy * 14;
    const py = ux * 14;
    elastico.setAttribute(
      "d",
      `M ${pontaE.x} ${pontaE.y} L ${sx + px} ${sy + py} Q ${sx + ux * 8} ${sy + uy * 8} ${sx - px} ${sy - py} L ${pontaD.x} ${pontaD.y}`
    );
    const tensao = Math.min(1, Math.hypot(dx, dy) / PUXAO_MAX);
    elastico.style.strokeWidth = String(4 - tensao * 2);
  }

  function posicionar(dx, dy) {
    botao.style.transform = dx || dy ? `translate(${dx}px, ${dy}px)` : "";
  }

  botao.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || lancando) return;
    puxao = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, ativo: false };
    puxao.centro = centroRepouso();
  });

  botao.addEventListener("pointermove", (e) => {
    if (!puxao || e.pointerId !== puxao.id) return;
    let dx = e.clientX - puxao.x0;
    let dy = e.clientY - puxao.y0;
    if (!puxao.ativo) {
      if (Math.hypot(dx, dy) < 6) return;
      puxao.ativo = true;
      try {
        botao.setPointerCapture(e.pointerId);
      } catch {
        // Sem captura, o puxão vale enquanto o ponteiro estiver no botão.
      }
      botao.classList.add("puxando");
      svg.classList.add("ativo");
    }
    // Estica em qualquer direção até o limite, sem sair da tela: no canto,
    // o natural é puxar para a esquerda ou para cima.
    const dist = Math.hypot(dx, dy);
    if (dist > PUXAO_MAX) {
      dx *= PUXAO_MAX / dist;
      dy *= PUXAO_MAX / dist;
    }
    const raio = botao.offsetWidth / 2 + 6;
    const c = puxao.centro;
    dx = Math.max(raio - c.x, Math.min(window.innerWidth - raio - c.x, dx));
    dy = Math.max(raio - c.y, Math.min(window.innerHeight - raio - c.y, dy));
    puxao.dx = dx;
    puxao.dy = dy;
    posicionar(dx, dy);
    desenharElastico(dx, dy);
  });

  function soltar(e) {
    if (!puxao || e.pointerId !== puxao.id) return;
    const { ativo, dx, dy } = puxao;
    puxao = null;
    if (!ativo) return; // foi um clique comum; o evento click cuida
    suprimirClique = true;
    setTimeout(() => (suprimirClique = false), 0);
    botao.classList.remove("puxando");
    svg.classList.remove("ativo");
    const dist = Math.hypot(dx, dy);
    if (dist < PUXAO_MIN) {
      posicionar(0, 0);
      return;
    }
    lancar(Math.min(1, dist / PUXAO_MAX));
  }
  botao.addEventListener("pointerup", soltar);
  botao.addEventListener("pointercancel", soltar);

  // ---------- Lançamento ----------
  function lancar(forca) {
    lancando = true;
    mostrar(false); // .lancado mantém o botão à vista durante o voo
    // Quanto mais esticado, mais rápido sobe (de 900ms a 450ms).
    const duracao = 900 - forca * 450;
    if (!calmo.matches) {
      botao.classList.add("lancado");
      posicionar(0, -window.innerHeight - 100);
    } else {
      posicionar(0, 0);
    }
    window.smoothScrollTo(0, duracao);
    setTimeout(() => {
      botao.classList.remove("lancado");
      posicionar(0, 0);
      lancando = false;
      avaliar();
    }, duracao + 150);
  }

  botao.addEventListener("click", (e) => {
    if (suprimirClique) {
      e.preventDefault();
      return;
    }
    window.smoothScrollTo(0);
  });
});
