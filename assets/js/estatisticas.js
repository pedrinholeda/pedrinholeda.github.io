// Estatísticas de visita com o Umami (cloud.umami.is): sem cookies e sem nada
// que identifique a pessoa. O próprio Umami conta visitas, de onde vieram,
// país, aparelho e tempo de visita; aqui só se avisa o que a pessoa fez:
// cliques que importam, troca de tema e idioma, formulário enviado e easter
// eggs achados. Nunca vai junto o que a pessoa escreveu.
//
// O script do Umami (no <head>) é async, respeita o "não rastrear" do
// navegador e só conta no domínio do site: rodar localmente não conta. Se ele
// atrasar, os eventos esperam numa fila; se for bloqueado, nada acontece.
(function () {
  const fila = [];

  function evento(nome, dados) {
    const umami = window.umami;
    if (umami && typeof umami.track === "function") {
      despejar();
      umami.track(nome, dados);
    } else if (fila.length < 50) {
      fila.push([nome, dados]);
    }
  }

  function despejar() {
    const umami = window.umami;
    if (!umami || typeof umami.track !== "function") return;
    while (fila.length) umami.track(...fila.shift());
  }

  document.querySelector('script[src*="cloud.umami.is"]')?.addEventListener("load", despejar);
  window.addEventListener("load", despejar);
  window.estatistica = evento;

  // ---------- Cliques ----------
  const REDES = { "linkedin.com": "linkedin", "github.com": "github" };
  document.addEventListener("click", (e) => {
    const alvo = e.target.closest?.("a, button");
    if (!alvo) return;
    if (alvo.matches(".cta")) return evento("fale-comigo");
    if (alvo.matches(".cta-secondary")) return evento("ver-experiencias");
    if (alvo.id === "tema-toggle") {
      // O tema troca no mesmo clique: lê depois.
      return setTimeout(() => evento("tema", { para: document.documentElement.dataset.tema }));
    }
    if (alvo.id === "lang-toggle") {
      return setTimeout(() => evento("idioma", { para: (document.documentElement.lang || "").slice(0, 2) }));
    }
    const href = alvo.getAttribute("href") || "";
    const loja = href.includes("apps.apple.com") ? "App Store" : href.includes("play.google.com") ? "Google Play" : null;
    if (loja) {
      // Nome do app no texto escondido do link ("Livelo: App Store").
      const app = (alvo.querySelector(".sr-only")?.textContent || "").replace(/:\s*$/, "").trim();
      return evento("loja", { app, loja });
    }
    for (const [dominio, rede] of Object.entries(REDES)) {
      if (href.includes(dominio)) return evento("rede", { rede });
    }
  });

  // ---------- Easter eggs ----------
  const achou = (qual) => evento("easter-egg", { qual });
  document.addEventListener("cafe-derramado", () => achou("cafe-derramado"));
  document.addEventListener("caneca-segurada", () => achou("segurar-caneca"));
  const cracha = document.querySelector(".cracha");
  cracha?.addEventListener("click", () => {
    // Conta quando o verso aparece, não quando volta para a frente.
    setTimeout(() => cracha.getAttribute("aria-pressed") === "true" && achou("cracha"));
  });
})();
