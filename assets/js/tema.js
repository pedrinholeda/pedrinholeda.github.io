// Botão de tema claro/escuro. O tema inicial já foi aplicado por um script
// no <head> (escolha salva ou preferência do sistema); aqui o botão troca,
// salva a escolha e avisa os desenhos em canvas com o evento "tema".
(function () {
  const raiz = document.documentElement;
  const botao = document.getElementById("tema-toggle");
  const meta = document.querySelector('meta[name="theme-color"]');
  const sistema = window.matchMedia("(prefers-color-scheme: light)");

  function salvo() {
    try {
      return localStorage.getItem("tema");
    } catch {
      return null;
    }
  }

  function aplicar(tema) {
    // Troca de uma vez: sem transição, nada muda de cor em tempos diferentes.
    raiz.classList.add("trocando-tema");
    raiz.setAttribute("data-tema", tema);
    void raiz.offsetWidth; // aplica os estilos novos antes de religar as transições
    requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove("trocando-tema")));
    if (botao) botao.setAttribute("aria-pressed", String(tema === "claro"));
    if (meta) meta.setAttribute("content", tema === "claro" ? "#f5f5f2" : "#000000");
    document.dispatchEvent(new CustomEvent("tema", { detail: tema }));
  }

  aplicar(raiz.getAttribute("data-tema") === "claro" ? "claro" : "escuro");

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

  // Sem escolha salva, acompanha o sistema se ele mudar.
  sistema.addEventListener?.("change", (e) => {
    if (!salvo()) aplicar(e.matches ? "claro" : "escuro");
  });
})();
