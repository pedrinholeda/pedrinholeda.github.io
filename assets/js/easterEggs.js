// Segredos do site. Nenhum atrapalha quem só quer ler:
// - um recado em ASCII no console, com uma dica;
// - segurar a caneca do topo (dedo ou mouse): ela vira um celular, e segurar
//   o celular a traz de volta;
// - cinco cliques seguidos no logo: a caneca tomba e derrama o café;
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
