// Cabeçalho: menu do celular, barra que some ao descer e volta ao subir,
// e destaque do link da seção que está na tela.
document.addEventListener("DOMContentLoaded", function () {
  // Elementos de controle do menu
  const menuToggle = document.getElementById("menuToggle");
  const menuAberto = document.querySelector(".menu-aberto");
  const navLinks = document.querySelectorAll(".nav-menu a");
  const desktopNavLinks = document.querySelectorAll(".nav-desktop a");
  const allNavLinks = document.querySelectorAll("[data-section]");
  const body = document.body;
  const header = document.querySelector(".header");

  // Verificação de elementos antes de usar
  if (!menuToggle || !menuAberto) {
    console.warn("Elementos do menu não encontrados");
    return;
  }

  // O estado aberto/fechado é o do próprio checkbox (marcado = aberto).
  function setMenuOpen(isOpen) {
    menuToggle.checked = isOpen;
    menuAberto.classList.toggle("active", isOpen);
    body.classList.toggle("no-scroll", isOpen);
    if (header) {
      header.classList.toggle("menu-ligado", isOpen);
      if (isOpen) header.classList.remove("header-oculto");
    }
  }

  // Abre/fecha o menu ao mudar o estado do checkbox
  menuToggle.addEventListener("change", function () {
    setMenuOpen(menuToggle.checked);
  });

  // Fecha o menu ao clicar em um link de navegação
  [...navLinks, ...desktopNavLinks].forEach((link) => {
    link.addEventListener("click", function () {
      setMenuOpen(false);
    });
  });

  // A pílula some ao descer e volta ao subir. Fica à vista no topo, com o
  // menu aberto ou com o foco do teclado dentro dela.
  let ultimoY = window.scrollY;
  function esconderAoRolar() {
    const y = window.scrollY;
    const delta = y - ultimoY;
    if (Math.abs(delta) < 6) return;
    ultimoY = y;
    const preso = menuToggle.checked || header.querySelector(":focus-visible");
    header.classList.toggle("header-oculto", delta > 0 && y > 120 && !preso);
  }
  // Quem chega pelo Tab encontra a barra de volta.
  if (header) header.addEventListener("focusin", () => header.classList.remove("header-oculto"));

  // Header compacto + seção ativa (requestAnimationFrame)
  let scrollTicking = false;
  function onScroll() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      if (header) {
        header.classList.toggle("header-scrolled", window.scrollY > 50);
        esconderAoRolar();
      }
      // Ativa a última seção cujo topo já passou de 40% da altura da tela, ou
      // seja, a que a pessoa está vendo. No fim da página, a última seção.
      const linha = window.innerHeight * 0.4;
      const noFim = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      let current = "inicio";
      sections.forEach((section) => {
        if (section.id && (noFim || section.getBoundingClientRect().top <= linha)) {
          current = section.id;
        }
      });
      allNavLinks.forEach((link) => {
        link.classList.toggle("active", link.dataset.section === current);
      });
      scrollTicking = false;
    });
  }
  const sections = document.querySelectorAll("main, section[id]");
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Melhorias de acessibilidade - navegação por teclado
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && menuAberto.classList.contains("active")) {
      setMenuOpen(false);
    }
  });
});
