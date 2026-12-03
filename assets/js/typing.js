document.addEventListener("DOMContentLoaded", function () {
  const typedEl = document.querySelector(".typed");
  if (!typedEl) return;

  const getStrings = () =>
    window.getI18n?.().typedStrings ?? ["mobile", "React Native", "TypeScript", "iOS", "Flutter"];

  const criar = () =>
    new Typed(typedEl, {
      strings: getStrings(),
      typeSpeed: 100,
      backSpeed: 50,
      backDelay: 1500,
      startDelay: 500,
      loop: true,
      showCursor: true,
    });

  let typedInstance = criar();

  // Ao trocar o idioma, recomeça a digitação com as palavras do novo idioma.
  window.addEventListener("langChange", function () {
    typedInstance.destroy();
    typedInstance = criar();
  });
});
