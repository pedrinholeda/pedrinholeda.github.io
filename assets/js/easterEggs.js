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
  // avisa com "cafe-derramado"), eles continuam descendo pela página, e cada
  // seção ganha uma marca de caneca num canto, que aparece quando entra na
  // tela. Fica até recarregar ou até segurar a caneca de novo, mesmo que
  // alguém traga outro café.
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
  let espalhado = null;
  let vigia = null;

  // Uma marca de caneca em caracteres: anel falhado, mais grosso de um lado,
  // e uns respingos em volta. Células são mais altas que largas: o anel
  // leva mais colunas que linhas para sair redondo.
  function marcaDeCaneca(raio) {
    const linhas = raio * 2 + 3;
    const colunas = Math.round(raio * 3.7) + 4;
    const meioL = (linhas - 1) / 2;
    const meioC = (colunas - 1) / 2;
    const falha = Math.random() * Math.PI * 2;
    const saida = [];
    for (let l = 0; l < linhas; l++) {
      let linha = "";
      for (let c = 0; c < colunas; c++) {
        const dx = (c - meioC) / 1.85;
        const dy = l - meioL;
        const d = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const grosso = 0.5 + 0.35 * Math.cos(ang - falha - Math.PI);
        const noAnel = Math.abs(d - raio) < grosso;
        const falhado = Math.cos(ang - falha) > 0.86;
        if (noAnel && !falhado) linha += Math.abs(d - raio) < grosso * 0.45 ? "@" : grosso > 0.6 ? "%" : ":";
        else if (d > raio + 1 && Math.random() < 0.025) linha += Math.random() < 0.5 ? "." : "°";
        else linha += " ";
      }
      saida.push(linha.replace(/\s+$/, ""));
    }
    return saida.join("\n");
  }

  // Filete de dois caracteres de largura, denso como café, que afina e
  // termina numa gota.
  const FILETE = "#8%#S8"; // o mesmo do asciiHero.js, para emendar sem degrau
  function filete(comprimento) {
    const n = Math.max(4, Math.round(comprimento / 13));
    const corpo = Array.from({ length: n - 3 }, (_, i) => {
      const a = FILETE[(i * 3) % FILETE.length];
      const b = FILETE[(i * 3 + 1) % FILETE.length];
      return i > n - 7 ? ` ${a}` : a + b; // afina perto do fim
    });
    return [...corpo, " :", "(@)", " '"].join("\n");
  }

  function espalharCafe(pontos) {
    if (espalhado) return; // já tem café pela página: não empilha outro
    espalhado = document.createElement("div");
    espalhado.className = "cafe-espalhado";
    espalhado.setAttribute("aria-hidden", "true");
    espalhado.style.height = `${document.documentElement.scrollHeight}px`;
    // Filetes: descem da base do topo, cada um com o seu comprimento.
    for (const [i, p] of pontos.entries()) {
      const comprimento = 90 + ((i * 97) % 3) * 70 + Math.random() * 60;
      const el = document.createElement("pre");
      el.className = "cafe-escorrido";
      el.textContent = filete(comprimento);
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      el.style.setProperty("--duracao", `${(comprimento / 110).toFixed(2)}s`);
      espalhado.append(el);
    }
    // Uma marca por seção, alternando os cantos, longe do meio do texto.
    const secoes = [...document.querySelectorAll("main ~ section[id], #footer")];
    const largura = document.documentElement.clientWidth;
    const manchas = [];
    for (const [i, secao] of secoes.entries()) {
      const r = secao.getBoundingClientRect();
      const mancha = document.createElement("pre");
      mancha.className = "cafe-mancha";
      const raio = largura < 600 ? 4 : 5 + (i % 2);
      mancha.textContent = marcaDeCaneca(raio);
      // Largura da marca em px (7px por coluna, como no topo): encosta no
      // canto, com um pedaço para fora da tela.
      const larguraMarca = (Math.round(raio * 3.7) + 4) * 7;
      const esquerda = i % 2 === 0;
      const x = esquerda
        ? -larguraMarca * (0.15 + Math.random() * 0.15)
        : largura - larguraMarca * (0.7 + Math.random() * 0.15);
      mancha.style.left = `${Math.round(x)}px`;
      mancha.style.top = `${Math.round(r.top + window.scrollY + r.height * (0.2 + Math.random() * 0.5))}px`;
      mancha.style.setProperty("--giro", `${Math.round(Math.random() * 60 - 30)}deg`);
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

  document.addEventListener("cafe-derramado", (e) => espalharCafe(e.detail?.pontos || []));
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
