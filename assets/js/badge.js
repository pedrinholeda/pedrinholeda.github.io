// Crachá pendurado na seção Sobre. Dá para puxar e soltar (ele balança
// preso ao cordão até parar) e clicar ou apertar Enter para virar.
// Com "reduzir movimento", não balança: volta direto para o lugar.
// Ao ser puxado, o cartão inclina em 3D e um reflexo corre pelo plástico.
(function () {
  const area = document.querySelector(".cracha-area");
  if (!area) return;
  const cracha = area.querySelector(".cracha");
  const fita = area.querySelector(".cracha-fita");
  const frente = area.querySelector(".cracha-frente");
  const verso = area.querySelector(".cracha-verso");
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");

  const MOLA = 55; // puxa de volta para o repouso
  const ATRITO = 5.5; // freia o balanço
  const FOLGA = 90; // quanto o cordão estica além do comprimento

  let pos = { x: 0, y: 0 }; // deslocamento do furo em relação ao repouso
  let vel = { x: 0, y: 0 };
  let arrasto = null;
  let quadro = 0;
  let ultimo = 0;

  const cordao = () => parseFloat(getComputedStyle(area).getPropertyValue("--cordao")) || 120;

  function aplicar() {
    const L = cordao();
    // O cartão segue a direção do cordão, com um atraso pela velocidade.
    const angulo = -Math.atan2(pos.x, L + pos.y) - vel.x * 0.0004;
    const graus = Math.max(-40, Math.min(40, (angulo * 180) / Math.PI));
    // Inclinação em 3D pela velocidade: o cartão "vira o rosto" para o lado
    // em que é puxado e se acerta quando para.
    const giroY = Math.max(-28, Math.min(28, vel.x * 0.035));
    const giroX = Math.max(-16, Math.min(16, -vel.y * 0.022));
    cracha.style.transform =
      `translate(${pos.x}px, ${pos.y}px) rotate(${graus}deg) ` +
      `perspective(900px) rotateX(${giroX}deg) rotateY(${giroY}deg)`;
    cracha.style.setProperty("--brilho", `${50 - giroY * 2.2 - pos.x * 0.2}%`);
    cracha.style.setProperty("--brilho-forca", Math.min(0.85, 0.18 + Math.abs(giroY) / 22).toFixed(2));

    // Cordão: do alto da área até o furo, curvando quando está frouxo.
    const ax = area.clientWidth / 2;
    const fx = ax + pos.x;
    const fy = L + pos.y - 14; // termina no alto do mosquetão
    const dist = Math.hypot(fx - ax, fy);
    const frouxo = Math.max(0, L - dist) * 0.9;
    fita.setAttribute("d", `M ${ax} -20 Q ${(ax + fx) / 2 + frouxo * 0.3} ${fy / 2 + frouxo} ${fx} ${fy}`);
  }

  function passo(t) {
    const dt = Math.min((t - (ultimo || t)) / 1000, 0.033);
    ultimo = t;
    if (!arrasto) {
      vel.x += (-MOLA * pos.x - ATRITO * vel.x) * dt;
      vel.y += (-MOLA * 1.6 * pos.y - ATRITO * 1.4 * vel.y) * dt;
      pos.x += vel.x * dt;
      pos.y += vel.y * dt;
    }
    aplicar();
    const parado = Math.hypot(pos.x, pos.y) < 0.3 && Math.hypot(vel.x, vel.y) < 2;
    if (parado && !arrasto) {
      pos = { x: 0, y: 0 };
      vel = { x: 0, y: 0 };
      aplicar();
      quadro = 0;
      return;
    }
    quadro = requestAnimationFrame(passo);
  }

  function animar() {
    if (calmo.matches && !arrasto) {
      cancelAnimationFrame(quadro);
      quadro = 0;
      pos = { x: 0, y: 0 };
      vel = { x: 0, y: 0 };
      aplicar();
      return;
    }
    if (!quadro) {
      ultimo = 0;
      quadro = requestAnimationFrame(passo);
    }
  }

  function empurrar(vx) {
    if (calmo.matches) return;
    vel.x += vx;
    animar();
  }

  // Puxar com mouse ou dedo. Um toque sem arrastar vira o crachá.
  cracha.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    arrasto = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      pos0: { ...pos },
      movido: false,
      ultX: e.clientX,
      ultY: e.clientY,
      ultT: e.timeStamp,
      v: { x: 0, y: 0 },
    };
  });

  cracha.addEventListener("pointermove", (e) => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const dx = e.clientX - arrasto.x0;
    const dy = e.clientY - arrasto.y0;
    if (!arrasto.movido) {
      if (Math.hypot(dx, dy) < 6) return;
      arrasto.movido = true;
      try {
        cracha.setPointerCapture(e.pointerId);
      } catch {
        // Sem captura, o arrasto vale enquanto o ponteiro estiver no cartão.
      }
    }
    // O cordão estica só até um limite.
    const L = cordao();
    let x = arrasto.pos0.x + dx;
    let y = arrasto.pos0.y + dy;
    const dist = Math.hypot(x, L + y);
    const max = L + FOLGA;
    if (dist > max) {
      x *= max / dist;
      y = (L + y) * (max / dist) - L;
    }
    pos = { x, y };
    const dtMs = e.timeStamp - arrasto.ultT;
    if (dtMs > 0) {
      arrasto.v.x = arrasto.v.x * 0.5 + ((e.clientX - arrasto.ultX) / dtMs) * 500;
      arrasto.v.y = arrasto.v.y * 0.5 + ((e.clientY - arrasto.ultY) / dtMs) * 500;
    }
    arrasto.ultX = e.clientX;
    arrasto.ultY = e.clientY;
    arrasto.ultT = e.timeStamp;
    vel = { ...arrasto.v }; // o cartão inclina conforme é puxado
    animar();
  });

  function soltar(e) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    if (arrasto.movido) {
      vel = calmo.matches ? { x: 0, y: 0 } : { ...arrasto.v };
      cracha.dataset.arrastou = "1"; // o clique que vem a seguir não vira
    }
    arrasto = null;
    animar();
  }
  cracha.addEventListener("pointerup", soltar);
  cracha.addEventListener("pointercancel", soltar);
  cracha.addEventListener("dragstart", (e) => e.preventDefault());

  // Clique, Enter ou Espaço: vira, com um pequeno tranco.
  cracha.addEventListener("click", () => {
    if (cracha.dataset.arrastou) {
      delete cracha.dataset.arrastou;
      return;
    }
    const virado = cracha.getAttribute("aria-pressed") === "true";
    cracha.setAttribute("aria-pressed", String(!virado));
    // O leitor de tela lê só a face que está à mostra.
    frente.setAttribute("aria-hidden", String(!virado));
    verso.setAttribute("aria-hidden", String(virado));
    empurrar(virado ? -120 : 120);
  });

  // Ao aparecer na tela pela primeira vez, chega balançando.
  if ("IntersectionObserver" in window) {
    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      observador.disconnect();
      empurrar(260);
    }, { threshold: 0.4 });
    observador.observe(area);
  }

  window.addEventListener("resize", aplicar);
  aplicar();
})();
