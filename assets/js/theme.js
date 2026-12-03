// Botão de tema claro/escuro. O tema inicial já foi aplicado por um script
// no <head> (escolha salva ou, sem ela, o do sistema, com o claro de
// reserva); aqui o botão troca, salva a escolha e avisa os desenhos em
// canvas com o evento "tema". Sem escolha salva, acompanha o sistema ao vivo.
(function () {
  const raiz = document.documentElement;
  const botao = document.getElementById("tema-toggle");
  const meta = document.querySelector('meta[name="theme-color"]');
  function aplicar(tema) {
    // Troca de uma vez: sem transição, nada muda de cor em tempos diferentes.
    raiz.classList.add("trocando-tema");
    raiz.setAttribute("data-tema", tema);
    void raiz.offsetWidth; // aplica os estilos novos antes de religar as transições
    requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove("trocando-tema")));
    if (botao) botao.setAttribute("aria-pressed", String(tema === "claro"));
    if (meta) meta.setAttribute("content", tema === "claro" ? "#f3ead7" : "#000000");
    document.dispatchEvent(new CustomEvent("tema", { detail: tema }));
  }

  aplicar(raiz.getAttribute("data-tema") === "claro" ? "claro" : "escuro");

  function temEscolhaSalva() {
    try {
      const salvo = localStorage.getItem("tema");
      return salvo === "claro" || salvo === "escuro";
    } catch {
      return false;
    }
  }

  // O sistema mudou (ex.: modo escuro automático à noite): segue, a menos
  // que a pessoa já tenha escolhido pelo botão.
  const sistemaEscuro = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  sistemaEscuro?.addEventListener?.("change", (e) => {
    if (temEscolhaSalva()) return;
    aplicar(e.matches ? "escuro" : "claro");
  });

  if (botao) {
    botao.addEventListener("click", () => {
      const tema = raiz.getAttribute("data-tema") === "claro" ? "escuro" : "claro";
      try {
        localStorage.setItem("tema", tema);
      } catch {
        // Sem armazenamento: vale só nesta visita.
      }
      aplicar(tema);
    });
  }
})();
