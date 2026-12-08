// Segredos do site. Nenhum atrapalha quem só quer ler:
// - um recado em ASCII no console, com uma dica;
// - segurar a caneca do topo (dedo ou mouse): ela vira um celular, e segurar
//   o celular a traz de volta;
// - cinco cliques seguidos no logo: a caneca tomba e derrama o café, que
//   escorre para fora do topo e deixa marcas de caneca pelas seções;
// - no celular, deitar o aparelho (ou chacoalhar, no Android) também derrama;
// - o verso do crachá do Sobre (clique nele);
// - o código de barras do rodapé, que se lê com qualquer leitor.
(function () {
  // ---------- Console ----------
  const caneca = [
    "      ) )",
    "     ( (",
    "   .______.",
    "   |      |]",
    "   \\      /",
    "    `----'",
  ].join("\n");
  const pt = (document.documentElement.lang || "pt").startsWith("pt");
  const recado = pt
    ? "Oi! Já que você abriu o console: o código está no GitHub e eu adoraria conversar.\nDica: segure a caneca lá no topo."
    : "Hi! Since you opened the console: the code is on GitHub and I'd love to chat.\nHint: press and hold the mug up top.";
  console.log(`%c${caneca}`, "color:#ff4f5e;font-family:monospace;line-height:1.1");
  console.log(`%c${recado}`, "color:#e4e4df;font-family:monospace");
  console.log("%chttps://github.com/pedrinholeda", "color:#ff4f5e;font-family:monospace");

  const hero = () => window.asciiHero;

  // ---------- Segurar a caneca ----------
  // O topo avisa quando a figura é segurada (asciiHero.js). Caneca vira
  // celular e vice-versa; a caneca derramada volta a ser uma caneca cheia.
  document.addEventListener("caneca-segurada", () => {
    if (!hero()) return;
    hero().usar(hero().figura === "caneca" ? "celular" : "caneca");
  });

  // ---------- Derramar o café ----------
  // A caneca tomba. Com voltarEm, um tempo depois alguém passa outro café;
  // sem, ela fica derramada até alguém trazer outra.
  let reabastecer = 0;
  function derramar(voltarEm) {
    if (!hero()) return;
    clearTimeout(reabastecer);
    if (hero().figura !== "derramada") hero().usar("derramada");
    if (!voltarEm) return;
    reabastecer = setTimeout(() => {
      if (hero().figura === "derramada") hero().usar("caneca");
    }, voltarEm);
  }

  // ---------- Café espalhado pelo site ----------
  // Quando os filetes da caneca derramada chegam à base do topo (asciiHero.js
  // avisa com "cafe-derramado", com onde, a largura e a cor de cada um), eles
  // continuam descendo pela página até pingar. As seções ganham marcas de
  // caneca de verdade (anel mais escuro na borda, miolo aguado, contorno
  // irregular), sempre em espaço vazio, nunca por cima de texto, e que
  // aparecem quando entram na tela. Fica até recarregar ou até segurar a
  // caneca de novo, mesmo que alguém traga outro café.
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
  const SVG = "http://www.w3.org/2000/svg";
  let espalhado = null;
  let vigia = null;
  let marcas = 0; // para ids únicos dos filtros

  // Continuação de um filete: fio que ondula de leve, afina e termina numa
  // gota com brilho. Desenhado num SVG com a altura do comprimento.
  function filete(p, comprimento, cor, i) {
    const w = Math.max(1.6, p.largura);
    const margem = 10;
    const ondula = (y) => Math.sin(y * 0.045 + i * 2.3) * 1.2 * Math.min(1, y / 30);
    const fimFio = comprimento - 10;
    const esq = [];
    const dir = [];
    for (let y = 0; y <= fimFio; y += 5) {
      const larg = w * (1 - 0.35 * (y / fimFio)); // afina até a gota
      esq.push(`${(margem + ondula(y) - larg / 2).toFixed(1)},${y}`);
      dir.unshift(`${(margem + ondula(y) + larg / 2).toFixed(1)},${y}`);
    }
    const xg = margem + ondula(fimFio);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "cafe-escorrido");
    svg.setAttribute("width", margem * 2);
    svg.setAttribute("height", comprimento + 8);
    svg.style.left = `${p.x - margem}px`;
    svg.style.top = `${p.y}px`;
    svg.style.setProperty("--duracao", `${(comprimento / 120).toFixed(2)}s`);
    svg.innerHTML =
      `<polygon points="${esq.join(" ")} ${dir.join(" ")}" fill="${cor}"/>` +
      `<ellipse cx="${xg.toFixed(1)}" cy="${fimFio + 2}" rx="${(w * 1.3).toFixed(1)}" ry="${(w * 1.7).toFixed(1)}" fill="${cor}"/>` +
      `<ellipse cx="${(xg - w * 0.45).toFixed(1)}" cy="${(fimFio + 2 - w * 0.6).toFixed(1)}" rx="${(w * 0.3).toFixed(1)}" ry="${(w * 0.42).toFixed(1)}" fill="#fff" opacity="0.35"/>`;
    return svg;
  }

  // Marca de caneca: miolo aguado, anel mais escuro onde o café secou, um
  // segundo anel deslocado (a caneca foi apoiada duas vezes) e respingos. O
  // filtro de ruído deixa a borda irregular, como em papel.
  function marcaDeCaneca(tamanho) {
    const id = `cafe-marca-${++marcas}`;
    const semente = Math.floor(Math.random() * 1000);
    const falha = Math.round(Math.random() * 360);
    const respingos = Array.from({ length: 4 + Math.floor(Math.random() * 4) }, () => {
      const a = Math.random() * Math.PI * 2;
      const r = 50 + Math.random() * 9;
      return `<circle cx="${(Math.cos(a) * r).toFixed(1)}" cy="${(Math.sin(a) * r).toFixed(1)}" r="${(0.8 + Math.random() * 1.8).toFixed(1)}" fill="currentColor" opacity="${(0.25 + Math.random() * 0.3).toFixed(2)}"/>`;
    }).join("");
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "cafe-mancha");
    svg.setAttribute("viewBox", "-64 -64 128 128");
    svg.setAttribute("width", tamanho);
    svg.setAttribute("height", tamanho);
    svg.innerHTML =
      `<defs>` +
      `<filter id="${id}-borda" x="-20%" y="-20%" width="140%" height="140%">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${semente}"/>` +
      `<feDisplacementMap in="SourceGraphic" scale="7"/>` +
      `</filter>` +
      `<radialGradient id="${id}-aguado">` +
      `<stop offset="0" stop-color="currentColor" stop-opacity="0.1"/>` +
      `<stop offset="0.7" stop-color="currentColor" stop-opacity="0.18"/>` +
      `<stop offset="0.92" stop-color="currentColor" stop-opacity="0.42"/>` +
      `<stop offset="1" stop-color="currentColor" stop-opacity="0"/>` +
      `</radialGradient>` +
      `</defs>` +
      `<g filter="url(#${id}-borda)">` +
      `<circle r="44" fill="url(#${id}-aguado)"/>` +
      `<circle r="43.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-opacity="0.7" stroke-dasharray="190 12 50 22" transform="rotate(${falha})"/>` +
      `<circle cx="3" cy="-2" r="46" fill="none" stroke="currentColor" stroke-width="1" stroke-opacity="0.25" stroke-dasharray="80 60" transform="rotate(${falha + 120})"/>` +
      `</g>` +
      respingos;
    return svg;
  }

  // O que não pode ficar debaixo de uma mancha.
  const CONTEUDO = "h1, h2, h3, h4, p, li, a, button, label, input, textarea, img, .cracha-area, .apps-carrossel";

  // Caixa do elemento no documento sem contar transform: o conteúdo entra
  // deslizando (AOS) e, medido no meio da animação, pareceria em outro lugar.
  function caixaSemGiro(el) {
    if (!(el instanceof HTMLElement)) {
      const b = el.getBoundingClientRect();
      return { x: b.left + window.scrollX, y: b.top + window.scrollY, w: b.width, h: b.height };
    }
    let x = 0;
    let y = 0;
    for (let p = el; p; p = p.offsetParent) {
      x += p.offsetLeft;
      y += p.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }

  // Um lugar vazio na seção para uma mancha de tamanho t (px do documento),
  // ou null se não sobrar espaço. Pode sair um pouco pela lateral da tela.
  function lugarVazio(secao, t, largura) {
    const r = secao.getBoundingClientRect();
    const topo = r.top + window.scrollY;
    const ocupados = [...secao.querySelectorAll(CONTEUDO)]
      .map(caixaSemGiro)
      .filter((b) => b.w && b.h)
      .map((b) => ({ x0: b.x - 10, x1: b.x + b.w + 10, y0: b.y - 10, y1: b.y + b.h + 10 }));
    for (let tentativa = 0; tentativa < 60; tentativa++) {
      const x = -t * 0.3 + Math.random() * (largura - t * 0.4);
      const y = topo + Math.random() * Math.max(0, r.height - t);
      const livre = ocupados.every((o) => x + t < o.x0 || x > o.x1 || y + t < o.y0 || y > o.y1);
      if (livre) return { x, y };
    }
    return null;
  }

  function espalharCafe({ pontos = [], cor = "var(--cafe)" } = {}) {
    if (espalhado) return; // já tem café pela página: não empilha outro
    espalhado = document.createElement("div");
    espalhado.className = "cafe-espalhado";
    espalhado.setAttribute("aria-hidden", "true");
    espalhado.style.height = `${document.documentElement.scrollHeight}px`;
    // Filetes: descem da base do topo, cada um com o seu comprimento.
    for (const [i, p] of pontos.entries()) {
      espalhado.append(filete(p, 80 + ((i * 2) % 3) * 55 + Math.random() * 50, cor, i));
    }
    // Marcas de caneca nas seções, só onde não há conteúdo.
    const largura = document.documentElement.clientWidth;
    const tamanho = largura < 600 ? 104 : 150;
    const manchas = [];
    for (const secao of document.querySelectorAll("main ~ section[id], #footer")) {
      const lugar = lugarVazio(secao, tamanho, largura);
      if (!lugar) continue;
      const mancha = marcaDeCaneca(tamanho);
      mancha.style.left = `${Math.round(lugar.x)}px`;
      mancha.style.top = `${Math.round(lugar.y)}px`;
      mancha.style.setProperty("--giro", `${Math.round(Math.random() * 360)}deg`);
      espalhado.append(mancha);
      manchas.push(mancha);
    }
    document.body.append(espalhado);
    // Os filetes correm no quadro seguinte, para a transição pegar.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      espalhado?.querySelectorAll(".cafe-escorrido").forEach((el) => el.classList.add("correndo"));
    }));
    // Marcas aparecem quando entram na tela; com "reduzir movimento", todas já.
    if (calmo.matches || !("IntersectionObserver" in window)) {
      manchas.forEach((m) => m.classList.add("visivel"));
      return;
    }
    vigia = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("visivel");
        vigia.unobserve(e.target);
      }
    });
    manchas.forEach((m) => vigia.observe(m));
  }

  function limparCafe() {
    if (!espalhado) return;
    const indo = espalhado;
    espalhado = null;
    vigia?.disconnect();
    vigia = null;
    indo.classList.add("limpando");
    setTimeout(() => indo.remove(), calmo.matches ? 0 : 600);
  }

  document.addEventListener("cafe-derramado", (e) => espalharCafe(e.detail || {}));
  document.addEventListener("caneca-segurada", limparCafe);

  // ---------- Cinco cliques no logo ----------
  const logo = document.querySelector(".header .logo a");
  let cliques = [];
  if (logo) {
    logo.addEventListener("click", () => {
      const agora = Date.now();
      cliques = cliques.filter((t) => agora - t < 2500);
      cliques.push(agora);
      if (cliques.length < 5) return;
      cliques = [];
      derramar(9000);
    });
  }

  // ---------- Celular: deitar ou chacoalhar ----------
  // Só em tela de toque: no computador, a janela muda de formato o tempo todo.
  const toque = window.matchMedia("(pointer: coarse)");
  const deitado = window.matchMedia("(orientation: landscape)");

  // Deitar o celular derrama o café, que fica derramado enquanto ele estiver
  // deitado; ficar em pé de novo traz outro. Não pede permissão nenhuma.
  deitado.addEventListener?.("change", (e) => {
    if (!toque.matches || !hero()) return;
    if (e.matches) derramar(0);
    else if (hero().figura === "derramada") {
      clearTimeout(reabastecer);
      hero().usar("caneca");
    }
  });

  // Chacoalhar derrama onde o navegador entrega o sensor de movimento sem
  // perguntar (Android). O site nunca chama requestPermission: no iPhone, que
  // só manda o sensor depois de uma janela de permissão, os eventos não chegam
  // e lá vale só o deitar. (O Chrome também tem requestPermission, mas aprova
  // sem perguntar; por isso a existência dele não serve para reconhecer o iPhone.)
  if (typeof DeviceMotionEvent !== "undefined") {
    const FORCA = 15; // m/s², sem a gravidade: um chacoalhão, não um passo
    let picos = [];
    let anterior = null; // para aparelhos que só dão a aceleração com gravidade
    const topoVisivel = () => {
      const r = document.getElementById("inicio")?.getBoundingClientRect();
      return !!r && r.bottom > 0 && r.top < window.innerHeight;
    };
    window.addEventListener("devicemotion", (e) => {
      if (!toque.matches) return;
      let forca = 0;
      const a = e.acceleration;
      if (a && a.x !== null) {
        forca = Math.hypot(a.x, a.y || 0, a.z || 0);
      } else if (e.accelerationIncludingGravity && e.accelerationIncludingGravity.x !== null) {
        const g = e.accelerationIncludingGravity;
        if (anterior) forca = Math.hypot(g.x - anterior.x, (g.y || 0) - anterior.y, (g.z || 0) - anterior.z);
        anterior = { x: g.x, y: g.y || 0, z: g.z || 0 };
      }
      if (forca < FORCA) return;
      const agora = e.timeStamp;
      picos = picos.filter((t) => agora - t < 1000);
      // Picos colados são o mesmo tranco: conta um a cada 120 ms.
      if (picos.length && agora - picos[picos.length - 1] < 120) return;
      picos.push(agora);
      if (picos.length < 3 || !topoVisivel()) return;
      picos = [];
      derramar(9000);
    });
  }
})();
