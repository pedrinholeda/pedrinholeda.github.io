// "Sou desenvolvedor ___": a palavra troca pela stack, decifrando-se da
// esquerda para a direita a partir dos mesmos caracteres da caneca ASCII.
// A frase completa fica num texto só para leitor de tela (sr-only); a parte
// animada é aria-hidden, para não anunciar cada troca. Com "reduzir
// movimento", a palavra fica parada.
document.addEventListener("DOMContentLoaded", function () {
  const frase = document.querySelector(".destaque-inicio");
  const el = frase?.querySelector(".decifra");
  if (!el) return;

  const RUIDO = "@#%$S8X=+:;.";
  const PASSO_MS = 45; // cada letra leva dois passos para se assentar
  const PARADA_MS = 2200; // tempo que cada palavra fica na tela
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");

  const assentado = document.createElement("span");
  const ruido = document.createElement("span");
  ruido.className = "decifra-ruido";

  const palavras = () =>
    window.getI18n?.().heroPalavras ?? ["mobile", "React Native", "TypeScript", "iOS", "Flutter"];

  let lista = palavras();
  let indice = 0;
  let larguras = [];
  let espera = 0;
  let quadro = 0;

  function mostrar(texto) {
    ruido.remove();
    el.textContent = texto;
  }

  // Mede cada palavra e a altura da frase com cada uma, antes de pintar: a
  // largura anima de uma palavra para a outra e a frase reserva a altura da
  // mais alta (no celular, "React Native" pode quebrar a linha). Assim nada
  // embaixo pula durante a troca.
  let medirDepois = false;
  function medir() {
    // No meio de uma troca, mede quando ela terminar.
    if (ruido.isConnected) {
      medirDepois = true;
      return;
    }
    const atual = el.textContent;
    el.style.width = "auto";
    frase.style.minHeight = "";
    // Se alguma palavra quebra a linha, todas vão para a linha de baixo.
    frase.classList.remove("quebra");
    const alturas = lista.map((p) => {
      el.textContent = p;
      return frase.offsetHeight;
    });
    frase.classList.toggle("quebra", Math.max(...alturas) > Math.min(...alturas));
    let alta = 0;
    larguras = lista.map((p) => {
      el.textContent = p;
      alta = Math.max(alta, frase.offsetHeight);
      return el.offsetWidth;
    });
    frase.style.minHeight = `${alta}px`;
    el.textContent = atual;
    const i = lista.indexOf(atual);
    el.style.width = i >= 0 ? `${larguras[i]}px` : "auto";
  }

  function decifrar(alvo, largura, fim) {
    el.style.width = `${largura}px`;
    el.textContent = "";
    el.append(assentado, ruido);
    let passo = 0;
    const total = alvo.length * 2;
    const quadroSeguinte = () => {
      const prontas = Math.floor(passo / 2);
      assentado.textContent = alvo.slice(0, prontas);
      ruido.textContent = Array.from(alvo.slice(prontas), (c) =>
        c === " " ? " " : RUIDO[(Math.random() * RUIDO.length) | 0]
      ).join("");
      if (passo++ >= total) {
        mostrar(alvo);
        if (medirDepois) {
          medirDepois = false;
          medir();
        }
        fim();
        return;
      }
      quadro = setTimeout(quadroSeguinte, PASSO_MS);
    };
    quadroSeguinte();
  }

  function proxima() {
    // Aba escondida: não gasta nada, tenta de novo depois.
    if (document.hidden) {
      espera = setTimeout(proxima, PARADA_MS);
      return;
    }
    indice = (indice + 1) % lista.length;
    decifrar(lista[indice], larguras[indice], () => {
      espera = setTimeout(proxima, PARADA_MS);
    });
  }

  function comecar() {
    clearTimeout(espera);
    clearTimeout(quadro);
    lista = palavras();
    indice = 0;
    mostrar(lista[0]);
    medir();
    if (!calmo.matches) espera = setTimeout(proxima, PARADA_MS);
  }

  comecar();
  // A fonte final muda as larguras; o idioma muda as palavras.
  document.fonts?.ready.then(medir);
  window.addEventListener("resize", medir);
  window.addEventListener("langChange", comecar);
  calmo.addEventListener?.("change", comecar);
});
