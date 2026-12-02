// Segredos do site. Nenhum atrapalha quem só quer ler:
// - um recado em ASCII no console, com uma dica;
// - código Konami (↑ ↑ ↓ ↓ ← → ← → B A): a caneca do topo vira um celular;
// - cinco cliques seguidos no logo: a caneca tomba e derrama o café;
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
    ? "Oi! Já que você abriu o console: o código está no GitHub e eu adoraria conversar.\nDica: ↑ ↑ ↓ ↓ ← → ← → B A"
    : "Hi! Since you opened the console: the code is on GitHub and I'd love to chat.\nHint: ↑ ↑ ↓ ↓ ← → ← → B A";
  console.log(`%c${caneca}`, "color:#ff4f5e;font-family:monospace;line-height:1.1");
  console.log(`%c${recado}`, "color:#e4e4df;font-family:monospace");
  console.log("%chttps://github.com/pedrinholeda", "color:#ff4f5e;font-family:monospace");

  const hero = () => window.asciiHero;

  // ---------- Código Konami ----------
  const KONAMI = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
  let progresso = 0;
  document.addEventListener("keydown", (e) => {
    // Não interfere em quem está digitando no formulário.
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    const tecla = (e.key || "").toLowerCase();
    if (tecla === KONAMI[progresso]) {
      progresso += 1;
    } else {
      progresso = tecla === KONAMI[0] ? 1 : 0;
    }
    if (progresso < KONAMI.length) return;
    progresso = 0;
    if (!hero()) return;
    hero().usar(hero().figura === "celular" ? "caneca" : "celular");
  });

  // ---------- Cinco cliques no logo ----------
  const logo = document.querySelector(".header .logo a");
  let cliques = [];
  let reabastecer = 0;
  if (logo) {
    logo.addEventListener("click", () => {
      const agora = Date.now();
      cliques = cliques.filter((t) => agora - t < 2500);
      cliques.push(agora);
      if (cliques.length < 5 || !hero()) return;
      cliques = [];
      hero().usar("derramada");
      // Um tempo depois, alguém passa outro café.
      clearTimeout(reabastecer);
      reabastecer = setTimeout(() => {
        if (hero().figura === "derramada") hero().usar("caneca");
      }, 9000);
    });
  }
})();
