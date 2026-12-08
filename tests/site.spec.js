const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;

// Posição horizontal do trilho do carrossel de apps.
const posicaoTrilho = (page) =>
  page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector(".conteudo-apps")).transform).m41);

// O Umami de verdade nunca carrega nos testes: um dublê guarda os eventos em
// window.eventosUmami. Assim os testes não dependem da rede nem contam visita.
const UMAMI = "https://cloud.umami.is/**";
const dubleUmami = (rota) =>
  rota.fulfill({
    contentType: "application/javascript",
    body: "window.umami = { track: (nome, dados) => (window.eventosUmami = window.eventosUmami || []).push({ nome, dados }) };",
  });

// Todo teste falha se a página lançar erro de JavaScript.
let erros;
test.beforeEach(async ({ page }) => {
  erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  await page.route(UMAMI, dubleUmami);
  await page.goto("/");
});

test.afterEach(() => {
  expect(erros).toEqual([]);
});

// No celular, tema, idioma e neve ficam dentro do menu: abre o menu se o botão
// não estiver à vista, clica e fecha de novo.
async function ajuste(page, seletor) {
  // A barra some depois de descer: sobe um pouco, como quem procura por ela.
  if (await page.locator(".header.header-oculto").count()) {
    await page.evaluate(() => window.scrollBy({ top: -200, behavior: "instant" }));
    await expect(page.locator(".header")).not.toHaveClass(/header-oculto/);
  }
  const botao = page.locator(seletor);
  // Decide pelo layout (ícone do menu à vista, menu fechado), não pelo botão:
  // logo depois de mudar a largura da janela ele ainda pode estar sumindo.
  const abriu =
    (await page.locator("#menuToggleLabel").isVisible()) && !(await page.locator("#menuToggle").isChecked());
  if (abriu) await page.locator("#menuToggleLabel").click();
  await botao.click();
  if (abriu) {
    await page.locator("#menuToggleLabel").click();
    // Os ajustes saem com um fade curto: espera sumirem de vez.
    await expect(botao).toBeHidden();
  }
}

// Deixa os ajustes à vista: no celular, abre o menu.
async function mostrarAjustes(page) {
  if (await page.locator("#menuToggleLabel").isVisible()) await page.locator("#menuToggleLabel").click();
}

test("carrega com título e seções principais", async ({ page }) => {
  await expect(page).toHaveTitle(/Pedro Léda/);
  for (const id of ["sobre", "skills", "experiencia", "apps", "contato"]) {
    await expect(page.locator(`section#${id}`)).toHaveCount(1);
  }
});

test("em tela baixa, o Fale Comigo aparece sem precisar rolar", async ({ page }) => {
  // Notebook 1366x768 com as barras do navegador deixa uns 650px de janela, e
  // o botão para abaixo da linha em que o AOS dispara a entrada pela rolagem.
  const { width } = page.viewportSize();
  await page.setViewportSize({ width, height: 560 });
  await page.reload();
  const grupo = page.locator(".cta-group");
  await expect(grupo).toHaveClass(/aos-animate/);
  await expect.poll(() => grupo.evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("troca o idioma para inglês e volta", async ({ page }) => {
  await ajuste(page, "#lang-toggle");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("[data-i18n=apps_subtitle]")).toHaveText(/production apps I worked on/);
  await ajuste(page, "#lang-toggle");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
});

test("menu do celular abre e fecha", async ({ page, isMobile }) => {
  test.skip(!isMobile, "o menu sanduíche só aparece no celular");
  const botao = page.locator("#menuToggleLabel");
  const estado = page.locator("#menuToggle");
  await botao.click();
  await expect(estado).toBeChecked();
  await page.locator(".nav-menu a[data-section=apps]").click();
  await expect(estado).not.toBeChecked();
});

test("carrossel de apps anda sozinho", async ({ page }) => {
  await page.locator("#apps").scrollIntoViewIfNeeded();
  const antes = await posicaoTrilho(page);
  await page.waitForTimeout(1500);
  expect(await posicaoTrilho(page)).toBeLessThan(antes - 20);
});

test("carrossel de apps para com o mouse em cima", async ({ page, isMobile }) => {
  test.skip(isMobile, "sem mouse no celular");
  await page.locator("#apps").scrollIntoViewIfNeeded();
  const janela = page.locator(".apps-janela");
  await janela.hover();
  await page.waitForTimeout(1500);
  const parado = await posicaoTrilho(page);
  await page.waitForTimeout(500);
  expect(Math.abs((await posicaoTrilho(page)) - parado)).toBeLessThan(1);
});

test("cópias do carrossel ficam fora do teclado e do leitor de tela", async ({ page }) => {
  const copias = page.locator(".conteudo-apps > [aria-hidden=true]");
  expect(await copias.count()).toBeGreaterThan(0);
  expect(await copias.evaluateAll((els) => els.every((el) => el.inert))).toBe(true);
});

test("menu destaca a seção que ocupa a tela", async ({ page }) => {
  // Seção Apps começando a um terço da altura da tela: é ela que a pessoa está vendo.
  await page.evaluate(() => {
    const apps = document.getElementById("apps");
    const topo = apps.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: topo - window.innerHeight / 3, behavior: "instant" });
  });
  await expect(page.locator(".nav-desktop a[data-section=apps]")).toHaveClass(/active/);
  await expect(page.locator(".nav-desktop a.active")).toHaveCount(1);
});

test("menu destaca a última seção no fim da página", async ({ page }) => {
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(page.locator(".nav-desktop a[data-section=contato]")).toHaveClass(/active/);
});

test("sem violações de acessibilidade (axe)", async ({ page }) => {
  // As animações de entrada (AOS) deixam o conteúdo semitransparente até rolar; mostra tudo antes.
  await page.evaluate(() => document.querySelectorAll("[data-aos]").forEach((el) => el.classList.add("aos-animate")));
  await page.waitForTimeout(1500);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});

// Nenhuma palavra do título dos cards de Stack pode quebrar no meio, em PT e EN.
// Quebrar no hífen ("Cross-/platform") é permitido.
for (const largura of [360, 700, 900, 1024, 1366, 1920]) {
  test(`títulos da Stack não quebram palavras em ${largura}px`, async ({ page, isMobile }) => {
    test.skip(isMobile, "as larguras são definidas no próprio teste");
    await page.setViewportSize({ width: largura, height: 900 });
    for (const idioma of ["pt", "en"]) {
      if (idioma === "en") await ajuste(page, "#lang-toggle");
      const quebradas = await page.evaluate(() => {
        const ruins = [];
        document.querySelectorAll(".box-skills h3").forEach((h3) => {
          const texto = h3.firstChild;
          const re = /[^\s-]+/g;
          let m;
          while ((m = re.exec(texto.textContent))) {
            const r = document.createRange();
            r.setStart(texto, m.index);
            r.setEnd(texto, m.index + m[0].length);
            const linhas = new Set([...r.getClientRects()].map((c) => Math.round(c.top)));
            if (linhas.size > 1) ruins.push(m[0]);
          }
        });
        return ruins;
      });
      expect(quebradas, idioma).toEqual([]);
    }
  });
}

test.describe("ficha técnica", () => {
  test("cada seção tem a linha de ficha, traduzida", async ({ page }) => {
    await expect(page.locator(".ficha-secao")).toHaveCount(5);
    await expect(page.locator("[data-i18n=ficha_experiencia]")).toHaveText("6 empresas");
    await ajuste(page, "#lang-toggle");
    await expect(page.locator("[data-i18n=ficha_experiencia]")).toHaveText("6 companies");
  });

  test("rodapé mostra código de barras e hora de João Pessoa", async ({ page }) => {
    // 14 caracteres (*BORA UM CAFE*) com 5 barras cada
    await expect(page.locator("footer .ficha-barras rect")).toHaveCount(70);
    await expect(page.locator(".ficha-hora")).toHaveText(/^\d{2}:\d{2}$/);
    const hora = await page.locator(".ficha-hora").textContent();
    const esperado = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Fortaleza",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
    // tolera a virada de minuto entre a página e o teste
    const minutos = (t) => t.split(":").reduce((h, m) => Number(h) * 60 + Number(m));
    const diferenca = Math.abs(minutos(hora) - minutos(esperado)) % (24 * 60);
    expect(Math.min(diferenca, 24 * 60 - diferenca)).toBeLessThanOrEqual(1);
  });
});

test.describe("neve de Natal", () => {
  const abrirEm = async (page, data) => {
    await page.clock.setFixedTime(new Date(data));
    await page.goto("/");
  };

  for (const data of ["2026-12-01T00:00:00", "2026-12-15T12:00:00", "2026-12-26T23:59:00"]) {
    test(`botão aparece em ${data.slice(0, 10)}`, async ({ page }) => {
      await abrirEm(page, data);
      await mostrarAjustes(page);
      await expect(page.locator("#neve-toggle")).toBeVisible();
      await expect(page.locator("#neve-toggle")).toHaveText("🎄");
    });
  }

  for (const data of ["2026-11-30T23:59:00", "2026-12-27T00:00:00", "2027-01-01T12:00:00", "2026-07-10T12:00:00"]) {
    test(`nada de neve em ${data.slice(0, 10)}, mesmo ligada antes`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("neve", "1"));
      await abrirEm(page, data);
      await expect(page.locator("#neve-toggle")).toBeHidden();
      await expect(page.locator("canvas.neve")).toHaveCount(0);
    });
  }

  test("liga, não bloqueia cliques, fica salva e desliga", async ({ page, isMobile }) => {
    await abrirEm(page, "2026-12-10T12:00:00");
    const botao = page.locator("#neve-toggle");
    await expect(botao).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("canvas.neve")).toHaveCount(0);

    await ajuste(page, "#neve-toggle");
    await expect(botao).toHaveAttribute("aria-pressed", "true");
    const neve = page.locator("canvas.neve");
    await expect(neve).toBeVisible();
    await expect(neve).toHaveCSS("pointer-events", "none");
    // O elemento no centro da tela é o conteúdo, não a neve.
    const noCentro = await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2).className);
    expect(noCentro).not.toContain("neve");

    await page.reload();
    await expect(page.locator("#neve-toggle")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("canvas.neve")).toBeVisible();

    await ajuste(page, "#neve-toggle");
    await expect(page.locator("canvas.neve")).toBeHidden();
  });
});

test.describe("palavra que se decifra no topo", () => {
  const palavra = (page) => page.locator(".destaque-inicio .decifra");
  const assentada = (page) =>
    page.evaluate(() => {
      const el = document.querySelector(".destaque-inicio .decifra");
      return el.querySelector(".decifra-ruido")?.textContent ? null : el.textContent;
    });

  test("começa em mobile e passa pela stack, decifrando letras ASCII", async ({ page }) => {
    await page.goto("/");
    await expect(palavra(page)).toHaveText("mobile");
    // No meio da troca, o resto da palavra é ruído com os caracteres da caneca.
    await expect
      .poll(() => page.evaluate(() => document.querySelector(".decifra-ruido")?.textContent || ""), { timeout: 6000 })
      .toMatch(/^[@#%$S8X=+:;.]+$/);
    await expect.poll(() => assentada(page), { timeout: 6000 }).toBe("React Native");
    await expect.poll(() => assentada(page), { timeout: 6000 }).toBe("TypeScript");
  });

  test("a linha e o que vem embaixo não pulam enquanto a palavra troca", async ({ page }) => {
    await page.goto("/");
    await page.waitForTimeout(1500); // fim da entrada do topo
    const alturas = new Set();
    const topos = new Set();
    const inicios = new Set();
    let vazou = 0;
    for (let k = 0; k < 40; k++) {
      const m = await page.evaluate(() => {
        const caixa = document.querySelector(".destaque-inicio .decifra");
        const palavra = caixa.getBoundingClientRect();
        // O ruído é cortado na caixa da palavra (clip), e a caixa não sai da
        // tela nem cria rolagem para o lado.
        return {
          a: document.querySelector(".destaque-inicio").offsetHeight,
          t: document.querySelector(".paragrafo-inicio").offsetTop,
          // O começo da frase não anda para o lado (nem troca de linha).
          i: Math.round(document.querySelector(".destaque-inicio [data-i18n=hero_prefix]").getBoundingClientRect().left),
          w: Math.round(caixa.getBoundingClientRect().top),
          v: getComputedStyle(caixa).overflowX === "clip" ? Math.max(0, palavra.right - innerWidth) : 999,
          r: Math.max(0, document.documentElement.scrollWidth - innerWidth),
        };
      });
      alturas.add(m.a);
      topos.add(m.t);
      inicios.add(m.i + "," + m.w);
      vazou = Math.max(vazou, m.v, m.r);
      await page.waitForTimeout(150);
    }
    expect([...alturas]).toHaveLength(1);
    expect([...topos]).toHaveLength(1);
    expect([...inicios]).toHaveLength(1);
    expect(vazou).toBe(0);
  });

  test("leitor de tela ouve uma frase fixa com a stack, sem anúncio a cada troca", async ({ page }) => {
    await page.goto("/");
    const frase = page.locator(".destaque-inicio .sr-only");
    await expect(frase).toHaveText("Sou desenvolvedor mobile: React Native, TypeScript, iOS e Flutter.");
    await expect(page.locator('.destaque-inicio [aria-hidden="true"]')).toContainText("Sou desenvolvedor");
    await expect(page.locator(".destaque-inicio [aria-live]")).toHaveCount(0);
    await ajuste(page, "#lang-toggle");
    await expect(frase).toHaveText("I'm a mobile developer: React Native, TypeScript, Swift and Flutter.");
  });

  test("em inglês, as palavras trocam e o developer vem depois", async ({ page }) => {
    await page.goto("/");
    await ajuste(page, "#lang-toggle");
    await expect(page.locator('.destaque-inicio [aria-hidden="true"]')).toContainText("developer");
    await expect.poll(() => assentada(page), { timeout: 12000 }).toBe("Swift");
  });

  test("com movimento reduzido, a palavra fica parada em mobile", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForTimeout(5000);
    await expect(palavra(page)).toHaveText("mobile");
    await expect(page.locator(".decifra-ruido")).toHaveCount(0);
  });

  test("não carrega mais o Typed.js", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("script[src*=typed]")).toHaveCount(0);
    expect(await page.evaluate(() => typeof window.Typed)).toBe("undefined");
  });
});

test.describe("caneca ASCII no topo", () => {
  const retrato = (page) => page.locator("#ascii-hero").evaluate((c) => c.toDataURL());
  // A caneca está montada (não basta o canvas ter algo: o fundo vem antes).
  const canecaPronta = async (page) => {
    await expect.poll(() => page.evaluate(() => !!window.asciiHero.caixa), { timeout: 10000 }).toBe(true);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  };

  test("é decoração: escondida do leitor de tela e sem cliques", async ({ page }) => {
    await page.goto("/");
    const canvas = page.locator("#ascii-hero");
    await expect(canvas).toHaveAttribute("aria-hidden", "true");
    await expect(canvas).toHaveCSS("pointer-events", "none");
    await expect(page.locator('script[src*="particles"]')).toHaveCount(0);
    // O botão principal continua clicável por cima do desenho.
    const cta = page.locator(".cta-group .cta").first();
    await cta.scrollIntoViewIfNeeded();
    const caixa = await cta.boundingBox();
    const noBotao = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y).closest(".cta") !== null,
      [caixa.x + caixa.width / 2, caixa.y + caixa.height / 2]
    );
    expect(noBotao).toBe(true);
  });

  test("à direita no desktop; no celular vira fundo atrás do texto", async ({ page }, info) => {
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => window.asciiHero.boca.rx)).toBeGreaterThan(1);
    const nome = await page.locator("#welcome").boundingBox();
    const boca = await page.evaluate(() => window.asciiHero.boca);
    if (info.project.name === "desktop") {
      const lugar = await page.locator(".caneca-lugar").boundingBox();
      expect(lugar.x).toBeGreaterThan(nome.x + nome.width - 40);
      expect(boca.x).toBeGreaterThan(nome.x + nome.width - 40);
    } else {
      // Sem espaço próprio: a caneca fica no meio, atrás do texto.
      await expect(page.locator(".caneca-lugar")).toBeHidden();
      const largura = await page.evaluate(() => document.getElementById("inicio").clientWidth);
      expect(Math.abs(boca.x - largura / 2)).toBeLessThan(4);
      expect(boca.y).toBeGreaterThan(nome.y);
    }
  });

  test("no celular, a caneca fica abaixo dos botões, sem passar por trás deles", async ({ page, isMobile }) => {
    test.skip(!isMobile, "no desktop a caneca tem a coluna dela");
    for (const altura of [915, 740, 640]) {
      await page.setViewportSize({ width: 412, height: altura });
      await page.goto("/");
      await expect.poll(() => page.evaluate(() => window.asciiHero.boca.rx)).toBeGreaterThan(1);
      // Os botões entram deslizando: mede depois do fim da animação de entrada.
      await page.waitForTimeout(1500);
      const botoes = await page.locator(".conteudo-inicio .cta-group").boundingBox();
      const boca = await page.evaluate(() => window.asciiHero.boca);
      // A borda de trás da boca é o ponto mais alto da caneca.
      expect(boca.y - boca.ry * 1.3, `altura ${altura}`).toBeGreaterThan(botoes.y + botoes.height);
    }
  });

  test("no celular, com animações, a caneca fica colada embaixo dos botões e no tamanho certo", async ({ page, isMobile }) => {
    test.skip(!isMobile, "no desktop a caneca tem a coluna dela");
    // Sem "reduzir movimento": os botões entram deslizando (AOS) enquanto a
    // caneca mede onde eles estão.
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => window.asciiHero.boca.rx)).toBeGreaterThan(1);
    await page.waitForTimeout(2000); // fim das animações de entrada
    const botoes = await page.locator(".conteudo-inicio .cta-group").boundingBox();
    const boca = await page.evaluate(() => window.asciiHero.boca);
    const topoDaCaneca = boca.y - boca.ry * 1.3;
    expect(topoDaCaneca).toBeGreaterThan(botoes.y + botoes.height);
    // Colada nos botões, não largada no fim da tela...
    expect(topoDaCaneca - (botoes.y + botoes.height)).toBeLessThan(80);
    // ...e no tamanho que o espaço permite, não no mínimo.
    expect(boca.rx).toBeGreaterThan(35);
  });

  test("no celular, a caneca respira um pouco abaixo dos botões", async ({ page, isMobile }) => {
    test.skip(!isMobile, "no desktop a caneca tem a coluna dela");
    for (const altura of [915, 740]) {
      await page.setViewportSize({ width: 412, height: altura });
      await page.goto("/");
      await page.waitForTimeout(2000); // fim das animações de entrada
      const botoes = await page.locator(".conteudo-inicio .cta-group").boundingBox();
      const hero = await page.locator("#inicio").boundingBox();
      const caixa = await page.evaluate(() => window.asciiHero.caixa);
      const folga = hero.y + caixa.topo - (botoes.y + botoes.height);
      expect(folga, `altura ${altura}`).toBeGreaterThanOrEqual(24);
      expect(folga, `altura ${altura}`).toBeLessThan(80);
    }
  });

  test("a caneca só aparece com o texto do topo pronto e não pula depois", async ({ page, isMobile }) => {
    test.skip(!isMobile, "a quebra da palavra só acontece na tela estreita");
    // No CI a fonte da caneca chegava antes de o Decifrar rodar: a caneca
    // aparecia, a palavra ia para a linha de baixo, texto e botões desciam e
    // a caneca pulava atrás deles. O teste de "reduzir movimento" falhava.
    await page.route(/decifrar\.js$/, async (rota) => {
      await new Promise((r) => setTimeout(r, 1500));
      await rota.continue();
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => page.evaluate(() => !!window.asciiHero?.caixa), { intervals: [20] }).toBe(true);
    const primeira = await page.evaluate(() => window.asciiHero.caixa);
    await expect(page.locator(".destaque-inicio")).toHaveClass(/quebra/);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.asciiHero.caixa)).toEqual(primeira);
    // E a posição final respeita o respiro abaixo dos botões.
    const botoes = await page.locator(".conteudo-inicio .cta-group").boundingBox();
    const hero = await page.locator("#inicio").boundingBox();
    expect(hero.y + primeira.topo - (botoes.y + botoes.height)).toBeGreaterThanOrEqual(24);
  });

  test("no desktop, a caneca fica alinhada com o texto e dentro da coluna", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular a caneca fica embaixo dos botões");
    for (const [w, h] of [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      await page.waitForTimeout(2000); // fim das animações de entrada
      const hero = await page.locator("#inicio").boundingBox();
      const texto = await page.locator(".conteudo-inicio").boundingBox();
      const lugar = await page.locator(".caneca-lugar").boundingBox();
      const caixa = await page.evaluate(() => window.asciiHero.caixa);
      const meioCaneca = hero.y + (caixa.topo + caixa.base) / 2;
      const meioTexto = texto.y + texto.height / 2;
      // O meio da caneca (sem o vapor) bate com o meio do bloco de texto...
      expect(Math.abs(meioCaneca - meioTexto), `${w}x${h}`).toBeLessThan(24);
      // ...o pires aparece inteiro na primeira tela...
      expect(hero.y + caixa.base, `${w}x${h}`).toBeLessThanOrEqual(h);
      // ...e a asa termina na borda direita do conteúdo, sem passar dela.
      const direita = hero.x + caixa.direita;
      expect(direita, `${w}x${h}`).toBeLessThanOrEqual(lugar.x + lugar.width + 2);
      expect(direita, `${w}x${h}`).toBeGreaterThan(lugar.x + lugar.width - 30);
    }
  });

  test("o cursor deixa rastro e o clique abre uma onda no vapor", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => window.asciiHero.boca.rx)).toBeGreaterThan(1);
    const caixa = await page.locator("#inicio").boundingBox();
    await page.mouse.move(caixa.x + 20, caixa.y + caixa.height * 0.85);
    await page.mouse.move(caixa.x + caixa.width * 0.4, caixa.y + caixa.height * 0.85, { steps: 8 });
    expect(await page.evaluate(() => window.asciiHero.rastro)).toBeGreaterThan(10);
    await page.mouse.click(caixa.x + 30, caixa.y + caixa.height * 0.9);
    expect(await page.evaluate(() => window.asciiHero.ondas)).toBe(1);
  });

  test("o vapor sai em partículas soltas e, no celular, a caneca fica abaixo do texto", async ({ page, isMobile }) => {
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => window.asciiHero.particulas), { timeout: 8000 }).toBeGreaterThan(25);
    if (isMobile) {
      const boca = await page.evaluate(() => window.asciiHero.boca);
      const paragrafo = await page.locator(".conteudo-inicio [data-i18n=intro_text]").boundingBox();
      expect(boca.y).toBeGreaterThan(paragrafo.y + paragrafo.height);
    }
  });

  test("o café gira sozinho, sem precisar de clique", async ({ page }) => {
    await page.goto("/");
    await canecaPronta(page);
    // Só os pixels de dentro do café: o vapor nunca é desenhado ali. O café
    // tem fundo opaco, então a espuma aparece no brilho, não no alfa.
    const cafe = () =>
      page.evaluate(() => {
        const c = document.getElementById("ascii-hero");
        const b = window.asciiHero.boca;
        const k = c.width / c.clientWidth;
        const w = Math.round(b.rx * 1.2 * k);
        const h = Math.round(b.ry * 1.2 * k);
        const x = Math.round((b.x - b.rx * 0.6) * k);
        const y = Math.round((b.y - b.ry * 0.6) * k);
        const d = c.getContext("2d").getImageData(x, y, w, h).data;
        const brilho = [];
        for (let i = 0; i < d.length; i += 4) brilho.push(((d[i] + d[i + 1] + d[i + 2]) / 3) * (d[i + 3] / 255));
        return brilho;
      });
    const antes = await cafe();
    await page.waitForTimeout(1000);
    const depois = await cafe();
    // Limite relativo: no celular a caneca é fundo, desenhada bem mais fraca.
    const limite = Math.max(...antes, ...depois) * 0.3;
    const mudou = antes.filter((v, i) => Math.abs(v - depois[i]) > limite).length / antes.length;
    expect(mudou).toBeGreaterThan(0.05);
  });

  // Quanto de tinta há numa região do canvas: média do alfa, de 0 a 1.
  // A região é dada em unidades da boca da caneca (rx), a partir do centro dela.
  const tinta = (page, [x0, y0, x1, y1]) =>
    page.evaluate(
      ([x0, y0, x1, y1]) => {
        const c = document.getElementById("ascii-hero");
        const b = window.asciiHero.boca;
        const k = c.width / c.clientWidth;
        const px = (v) => Math.round(v * k);
        const x = px(b.x + x0 * b.rx);
        const y = px(b.y + y0 * b.rx);
        const dados = c.getContext("2d").getImageData(x, y, px((x1 - x0) * b.rx), px((y1 - y0) * b.rx)).data;
        let soma = 0;
        for (let i = 3; i < dados.length; i += 4) soma += dados[i];
        return soma / (dados.length / 4) / 255;
      },
      [x0, y0, x1, y1]
    );

  test("no tema claro, a caneca é um volume e o vapor aparece", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular a caneca é fundo e fica fraca de propósito");
    await page.emulateMedia({ reducedMotion: "reduce" }); // quadro parado: medida estável
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-tema", "claro");
    await expect.poll(() => page.evaluate(() => window.asciiHero.boca.rx)).toBeGreaterThan(1);
    await page.waitForTimeout(300);
    // Corpo: logo abaixo da boca, no meio da caneca.
    const corpo = await tinta(page, [-0.7, 0.6, 0.7, 1.4]);
    // Vapor: a coluna acima da boca.
    const vapor = await tinta(page, [-1.2, -3.2, 1.2, -0.6]);
    // Antes do fundo pintado e do vapor mais forte: corpo ~0,25 e vapor ~0,02.
    expect(corpo).toBeGreaterThan(0.55);
    expect(vapor).toBeGreaterThan(0.05);
  });

  test("desenha e se mexe", async ({ page }) => {
    await page.goto("/");
    await canecaPronta(page);
    const antes = await retrato(page);
    await page.waitForTimeout(400);
    expect(await retrato(page)).not.toBe(antes);
  });

  test("fica parada com reduzir movimento", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await canecaPronta(page);
    const antes = await retrato(page);
    await page.mouse.move(200, 300);
    await page.waitForTimeout(400);
    expect(await retrato(page)).toBe(antes);
  });

  test("só desenha depois da fonte ASCII e não redesenha quando ela chega", async ({ page }) => {
    // No CI a fonte da caneca chega devagar. Antes, um aviso de tamanho do
    // topo desenhava a caneca com a fonte reserva e, quando a fonte chegava,
    // ela era desenhada de novo (com outro vapor): um pulo, e o teste de
    // "reduzir movimento" acima falhava.
    let soltar;
    const liberada = new Promise((r) => (soltar = r));
    await page.route(/JetBrainsMono.*\.woff2$/, async (rota) => {
      await liberada;
      await rota.continue();
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.asciiHero.caixa), "desenhou com a fonte reserva").toBeNull();
    soltar();
    await canecaPronta(page);
    const antes = await retrato(page);
    await page.waitForTimeout(500);
    expect(await retrato(page)).toBe(antes);
  });
});

test.describe("crachá no Sobre", () => {
  test("fita impressa, mosquetão, dados e assinatura no verso", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".cracha-fita-texto textPath")).toContainText("PEDRO LÉDA");
    await expect(page.locator(".cracha-presilha")).toBeVisible();
    await expect(page.locator(".cracha-dados")).toContainText("João Pessoa");
    // Só a base: o ano e a validade repetiam o Sobre e não diziam nada.
    await expect(page.locator(".cracha-dados > span")).toHaveCount(1);
    await expect(page.locator(".cracha-dados")).not.toContainText(/2019|12\/26/);
    await expect(page.locator(".cracha-verso .cracha-assinatura path")).toHaveCount(1);
  });

  test("cabe na própria área e não cobre o título do Sobre", async ({ page, isMobile }) => {
    await page.locator("#sobre").scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const [cartao, area, titulo] = await Promise.all(
      [".cracha", ".cracha-area", ".sobre-saudacao"].map((s) => page.locator(s).boundingBox())
    );
    expect(cartao.y + cartao.height).toBeLessThanOrEqual(area.y + area.height);
    // No celular o crachá vem antes do texto: tem que terminar antes da saudação.
    if (isMobile) expect(cartao.y + cartao.height).toBeLessThanOrEqual(titulo.y);
  });

  test("inclina em 3D enquanto é puxado", async ({ page }) => {
    await page.goto("/");
    const cracha = page.locator(".cracha");
    await cracha.scrollIntoViewIfNeeded();
    const c = await cracha.boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width / 2 + 160, c.y + c.height / 2, { steps: 6 });
    const giro = await cracha.evaluate((el) => /rotateY\((-?[\d.]+)deg\)/.exec(el.style.transform)?.[1]);
    await page.mouse.up();
    expect(Math.abs(parseFloat(giro))).toBeGreaterThan(2);
  });

  const deslocamento = (page) =>
    page.locator(".cracha").evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return Math.hypot(m.m41, m.m42);
    });

  async function puxar(page, dx, dy) {
    const cracha = page.locator(".cracha");
    await cracha.scrollIntoViewIfNeeded();
    const c = await cracha.boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width / 2 + dx, c.y + c.height / 2 + dy, { steps: 8 });
  }

  test("vira com clique e com teclado", async ({ page }) => {
    const cracha = page.locator(".cracha");
    await cracha.scrollIntoViewIfNeeded();
    await expect(cracha).toHaveAttribute("aria-pressed", "false");
    await cracha.click();
    await expect(cracha).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".cracha-recado")).toContainText("virou o crachá");
    await expect(cracha).toHaveAccessibleName(/virou o crachá.*Virar crachá/);

    await cracha.focus();
    await page.keyboard.press("Enter");
    await expect(cracha).toHaveAttribute("aria-pressed", "false");

    await ajuste(page, "#lang-toggle");
    await expect(page.locator(".cracha-recado")).toContainText("flipped the badge");
    await expect(cracha).toHaveAccessibleName(/Pedro Léda.*Flip badge/);
  });

  test("puxar não vira, estica o cordão e volta ao lugar", async ({ page }) => {
    await puxar(page, 120, 40);
    expect(await deslocamento(page)).toBeGreaterThan(60);
    await page.mouse.up();
    await expect(page.locator(".cracha")).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => deslocamento(page), { timeout: 6000 }).toBeLessThan(1);
  });

  test("com reduzir movimento, volta na hora sem balançar", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await puxar(page, 120, 40);
    await page.mouse.up();
    expect(await deslocamento(page)).toBeLessThan(1);
  });
});

test.describe("voltar ao topo (estilingue)", () => {
  const botao = (page) => page.locator("#backToTop");

  test("só aparece depois do topo, ao subir ou perto do fim", async ({ page }) => {
    await expect(botao(page)).toHaveCSS("opacity", "0");
    await expect(botao(page)).toHaveCSS("pointer-events", "none");
    // Descendo pelo meio da página: continua escondido.
    for (const y of [900, 1400, 1900]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(80);
    }
    await expect(botao(page)).not.toHaveClass(/visivel/);
    // Subiu um pouco: aparece.
    await page.evaluate(() => window.scrollTo(0, 1700));
    await expect(botao(page)).toHaveClass(/visivel/);
    // Perto do fim: aparece mesmo descendo.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(botao(page)).not.toHaveClass(/visivel/);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(botao(page)).toHaveClass(/visivel/);
  });

  test("clique e teclado levam ao topo", async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await botao(page).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    // Escondido, segue no Tab: ao receber foco, aparece.
    await page.evaluate(() => window.scrollTo(0, 1500));
    await botao(page).focus();
    await expect(botao(page)).toHaveClass(/visivel/);
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("puxar e soltar lança para o topo; puxão curto só devolve", async ({ page, isMobile }) => {
    test.skip(isMobile, "arrasto com mouse; o toque usa os mesmos eventos de ponteiro");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(botao(page)).toHaveClass(/visivel/);
    const c = await botao(page).boundingBox();
    const meio = { x: c.x + c.width / 2, y: c.y + c.height / 2 };

    // Puxão curto: volta para o lugar e não rola.
    await page.mouse.move(meio.x, meio.y);
    await page.mouse.down();
    await page.mouse.move(meio.x, meio.y + 15, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);

    // Puxão longo: o elástico aparece e, ao soltar, a página sobe.
    const y0 = await page.evaluate(() => window.scrollY);
    await page.mouse.move(meio.x, meio.y);
    await page.mouse.down();
    await page.mouse.move(meio.x - 90, meio.y + 20, { steps: 8 }); // no canto, puxa para a esquerda
    await expect(page.locator("svg.estilingue")).toHaveClass(/ativo/);
    await page.mouse.up();
    await expect(page.locator("svg.estilingue")).not.toHaveClass(/ativo/);
    expect(y0).toBeGreaterThan(1000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("tem espaço embaixo para puxar o elástico para baixo", async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(botao(page)).toHaveClass(/visivel/);
    await botao(page).evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))); // fim da entrada
    const c = await botao(page).boundingBox();
    const meio = { x: c.x + c.width / 2, y: c.y + c.height / 2 };
    const tela = page.viewportSize();
    // O puxão para quando o botão encosta na borda (raio + 6px de folga).
    const sobra = tela.height - (c.width / 2 + 6) - meio.y;
    expect(sobra, "px de elástico puxando para baixo").toBeGreaterThanOrEqual(85);
    expect(tela.width - (c.x + c.width), "px até a borda direita").toBeGreaterThanOrEqual(30);
    // No fim da página, mais alto, ele não cobre o rodapé.
    for (const sel of [".rodape-assinatura", ".rodape-agora"]) {
      const r = await page.locator(sel).boundingBox();
      const cruza = r.x < c.x + c.width && c.x < r.x + r.width && r.y < c.y + c.height && c.y < r.y + r.height;
      expect(cruza, `botão em cima de ${sel}`).toBe(false);
    }

    // Puxar reto para baixo, como num estilingue, lança a página para o topo.
    await page.mouse.move(meio.x, meio.y);
    await page.mouse.down();
    await page.mouse.move(meio.x, meio.y + 90, { steps: 8 });
    await expect(page.locator("svg.estilingue")).toHaveClass(/ativo/);
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  });
});

test.describe("página 404", () => {
  const ENDERECO = "/projetos/app-que-sumiu";
  test.use({ locale: "pt-BR" });

  test("responde 404, mostra o endereço e leva de volta ao início", async ({ page }) => {
    const resposta = await page.goto(ENDERECO);
    expect(resposta.status()).toBe(404);
    await expect(page.locator("h1")).toHaveText("Esta página caiu num buraco negro.");
    await expect(page.locator(".caminho-404")).toHaveText(ENDERECO);
    await expect(page.locator("#buraco-negro")).toHaveAttribute("aria-hidden", "true");
    // Folha de estilo e script carregam mesmo num endereço com subpastas.
    await expect(page.locator(".cta")).toHaveCSS("border-radius", "50px");

    await page.locator(".cta").click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#welcome")).toBeVisible();
  });

  test("sem violações de acessibilidade (axe)", async ({ page }) => {
    await page.goto(ENDERECO);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });

  test("o buraco negro gira, e fica parado com reduzir movimento", async ({ page }) => {
    const retrato = () => page.locator("#buraco-negro").evaluate((c) => c.toDataURL());
    await page.goto(ENDERECO);
    await expect.poll(async () => (await retrato()).length).toBeGreaterThan(5000);
    const antes = await retrato();
    await page.waitForTimeout(300);
    expect(await retrato()).not.toBe(antes);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect.poll(async () => (await retrato()).length).toBeGreaterThan(5000);
    const parado = await retrato();
    await page.waitForTimeout(300);
    expect(await retrato()).toBe(parado);
  });

  test.describe("em inglês", () => {
    test.use({ locale: "en-US" });
    test("usa o idioma do navegador", async ({ page }) => {
      await page.goto(ENDERECO);
      await expect(page.locator("h1")).toHaveText("This page fell into a black hole.");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator(".cta")).toContainText("Back to the home page");
    });
  });
});

test.describe("easter eggs", () => {
  const figura = (page) => page.evaluate(() => window.asciiHero.figura);

  // Um ponto no corpo da caneca (abaixo da boca), em coordenadas da janela.
  async function pontoNaCaneca(page) {
    await expect.poll(() => page.evaluate(() => window.asciiHero.boca.rx)).toBeGreaterThan(1);
    // No celular os botões entram deslizando por cima da caneca: espera o fim.
    await page.waitForTimeout(1500);
    return page.evaluate(() => {
      const r = document.getElementById("inicio").getBoundingClientRect();
      const b = window.asciiHero.boca;
      return { x: r.left + b.x, y: r.top + b.y + b.rx * 0.8 };
    });
  }

  async function segurar(page, { x, y }, ms) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  }

  test("recado no console com a dica", async ({ page }) => {
    const mensagens = [];
    page.on("console", (m) => mensagens.push(m.text()));
    await page.reload();
    await expect.poll(() => mensagens.join(" ")).toContain("segure a caneca");
  });

  test("segurar a caneca troca pelo celular, e segurar o celular volta", async ({ page }) => {
    await expect.poll(() => figura(page)).toBe("caneca");
    const ponto = await pontoNaCaneca(page);
    await segurar(page, ponto, 1000);
    expect(await figura(page)).toBe("celular");
    await segurar(page, ponto, 1000);
    expect(await figura(page)).toBe("caneca");
  });

  test("o celular tem cara de celular: em pé, sem pires, com o ícone salmão na tela", async ({ page }) => {
    await page.evaluate(() => window.asciiHero.usar("celular"));
    await page.waitForTimeout(300);
    const k = await page.evaluate(() => window.asciiHero.caixa);
    // Antes ele ficava num pires e a figura saía quase quadrada.
    expect((k.base - k.topo) / (k.direita - k.esquerda)).toBeGreaterThan(1.5);
    const m = await page.evaluate(() => window.asciiHero.materiais);
    expect(m.pires || 0, "sem pires embaixo").toBe(0);
    // A tela é a maior parte da frente, com o ícone do aviso na cor de destaque.
    expect(m.tela).toBeGreaterThan((m.corpo || 0) * 1.5);
    expect(m.apps).toBeGreaterThanOrEqual(2);
  });

  test("a tela do celular é de bloqueio: hora grande, data e o aviso do café", async ({ page, isMobile }) => {
    test.skip(isMobile, "no celular a figura é fundo, pequena demais para o relógio grande");
    await page.evaluate(() => window.asciiHero.usar("celular"));
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => window.asciiHero.materiais);
    // 9:41 em blocos de 3x5: bem mais que as quatro letras da hora pequena.
    expect(m.hora, "relógio grande em blocos").toBeGreaterThan(20);
    expect(m.data, "data acima do relógio").toBeGreaterThanOrEqual(5);
    // "CAFÉ PRONTO" inteiro: dez letras, sem o espaço.
    expect(m.aviso, "aviso do café").toBe(10);
    expect(m.ilha, "ilha no topo").toBeGreaterThan(2);
    // De frente: virado, as linhas da tela cortariam as de caracteres e o
    // aviso sairia quebrado em duas linhas.
    const linhasDoAviso = await page.evaluate(() => window.asciiHero.linhasDoAviso);
    expect(linhasDoAviso).toBe(1);
  });

  // Ponto no meio da figura, em coordenadas da janela.
  async function meioDaFigura(page) {
    const k = await page.evaluate(() => window.asciiHero.caixa);
    const r = await page.locator("#inicio").boundingBox();
    return { x: r.x + (k.esquerda + k.direita) / 2, y: r.y + (k.topo + k.base) / 2 };
  }

  async function derramarPeloLogo(page) {
    const logo = page.locator(".header .logo a");
    for (let i = 0; i < 5; i++) await logo.click();
    expect(await figura(page)).toBe("derramada");
  }

  test("o café derramado escorre para fora do topo e deixa marcas pelas seções", async ({ page }) => {
    await derramarPeloLogo(page);
    const cafe = page.locator(".cafe-espalhado");
    // Os filetes saem do topo e a página os continua dali para baixo.
    await expect(cafe).toHaveCount(1, { timeout: 10000 });
    await expect(cafe).toHaveAttribute("aria-hidden", "true");
    await expect(cafe).toHaveCSS("pointer-events", "none");
    const escorridos = cafe.locator(".cafe-escorrido");
    await expect(escorridos).toHaveCount(3);
    const filetes = await page.evaluate(() => window.asciiHero.filetes);
    expect(filetes.every((f) => f.chegou)).toBe(true);
    for (const [i, f] of filetes.entries()) {
      const caixa = await escorridos.nth(i).boundingBox();
      // O SVG do filete tem 20px de largura, com o fio no meio.
      expect(Math.abs(caixa.x + caixa.width / 2 - f.x), "filete emenda na mesma coluna").toBeLessThan(2);
      expect(Math.abs(caixa.y - f.y), "filete começa onde o do topo termina").toBeLessThan(2);
    }
    // No máximo uma marca de caneca por seção e no rodapé, sem alargar a página.
    const secoes = await page.locator("main ~ section[id], #footer").count();
    const manchas = await cafe.locator(".cafe-mancha").count();
    expect(manchas).toBeGreaterThan(0);
    expect(manchas).toBeLessThanOrEqual(secoes);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test("as marcas de café nunca ficam por cima de texto, botão ou foto", async ({ page }) => {
    await derramarPeloLogo(page);
    await expect(page.locator(".cafe-mancha").first()).toHaveCount(1, { timeout: 10000 });
    const sobrepostos = await page.evaluate(() => {
      // Onde o elemento fica depois de entrar (sem o transform da animação).
      const caixa = (el) => {
        let x = 0;
        let y = 0;
        for (let p = el; p; p = p.offsetParent) {
          x += p.offsetLeft;
          y += p.offsetTop;
        }
        return { x0: x, x1: x + el.offsetWidth, y0: y, y1: y + el.offsetHeight, w: el.offsetWidth, h: el.offsetHeight };
      };
      // O carrossel conta inteiro (os apps dentro dele passam rolando).
      const conteudo = [...document.querySelectorAll("main ~ section[id], #footer")]
        .flatMap((s) => [...s.querySelectorAll("h1, h2, h3, h4, p, li, a, button, label, input, textarea, img, .cracha-area, .apps-carrossel")])
        .filter((el) => el instanceof HTMLElement && !el.parentElement.closest(".apps-carrossel"))
        .map((el) => ({ el, c: caixa(el) }))
        .filter(({ c }) => c.w && c.h);
      const achados = [];
      for (const m of document.querySelectorAll(".cafe-mancha")) {
        // Caixa sem o giro (o giro só alarga o quadrado, não o círculo).
        const base = m.parentElement.getBoundingClientRect();
        const [x, y, t] = [parseFloat(m.style.left), parseFloat(m.style.top), Number(m.getAttribute("width"))];
        const c = { x0: base.left + x, x1: base.left + x + t, y0: base.top + scrollY + y, y1: base.top + scrollY + y + t };
        for (const o of conteudo) {
          const toca = c.x0 < o.c.x1 && c.x1 > o.c.x0 && c.y0 < o.c.y1 && c.y1 > o.c.y0;
          if (toca) achados.push(o.el.tagName + "." + o.el.className);
        }
      }
      return achados;
    });
    expect(sobrepostos).toEqual([]);
  });

  test("as marcas de café aparecem conforme a página rola", async ({ page }) => {
    await derramarPeloLogo(page);
    const doRodape = page.locator(".cafe-mancha").last();
    await expect(doRodape).toHaveCount(1, { timeout: 10000 });
    await expect(doRodape).not.toHaveClass(/visivel/);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(doRodape).toHaveClass(/visivel/);
  });

  test("o café fica quando alguém traz outra caneca e some ao segurar a caneca", async ({ page }) => {
    await derramarPeloLogo(page);
    await expect(page.locator(".cafe-mancha").first()).toHaveCount(1, { timeout: 10000 });
    // Outra caneca chega sozinha (como depois de 9 s): as marcas ficam.
    await page.evaluate(() => window.asciiHero.usar("caneca"));
    await page.waitForTimeout(300);
    await expect(page.locator(".cafe-espalhado")).toHaveCount(1);
    // Segurar a caneca limpa a mesa.
    await page.waitForTimeout(1500); // fim da entrada do topo
    await segurar(page, await meioDaFigura(page), 1000);
    expect(await figura(page)).toBe("celular");
    await expect(page.locator(".cafe-espalhado")).toHaveCount(0);
  });

  test("com reduzir movimento, o café já aparece todo espalhado", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!window.asciiHero.caixa)).toBe(true);
    await derramarPeloLogo(page);
    await expect(page.locator(".cafe-escorrido.correndo")).toHaveCount(3);
    const manchas = await page.locator(".cafe-mancha").count();
    expect(manchas).toBeGreaterThan(0);
    await expect(page.locator(".cafe-mancha.visivel")).toHaveCount(manchas);
  });

  test("também vale com reduzir movimento", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await segurar(page, await pontoNaCaneca(page), 1000);
    expect(await figura(page)).toBe("celular");
  });

  test("clique rápido ou segurar fora da caneca não trocam", async ({ page }) => {
    const ponto = await pontoNaCaneca(page);
    await segurar(page, ponto, 120);
    expect(await figura(page)).toBe("caneca");
    // Canto de baixo à esquerda do topo: longe do texto e da caneca.
    const caixa = await page.locator("#inicio").boundingBox();
    await segurar(page, { x: caixa.x + 4, y: caixa.y + Math.min(caixa.height, 700) - 4 }, 1000);
    expect(await figura(page)).toBe("caneca");
  });

  // Um tranco do sensor de movimento, sem a gravidade.
  const tranco = (page, forca) =>
    page.evaluate((f) => {
      window.dispatchEvent(
        new DeviceMotionEvent("devicemotion", { acceleration: { x: f, y: f / 2, z: 0 }, interval: 16 })
      );
    }, forca);

  async function chacoalhar(page, vezes) {
    for (let i = 0; i < vezes; i++) {
      await tranco(page, i % 2 ? -22 : 22);
      await page.waitForTimeout(160);
    }
  }

  test("deitar o celular derrama o café, e ficar em pé traz outro", async ({ page, isMobile }) => {
    test.skip(!isMobile, "só em tela de toque");
    const { width, height } = page.viewportSize();
    await expect.poll(() => figura(page)).toBe("caneca");
    await page.setViewportSize({ width: height, height: width });
    await expect.poll(() => figura(page)).toBe("derramada");
    await page.setViewportSize({ width, height });
    await expect.poll(() => figura(page)).toBe("caneca");
  });

  test("chacoalhar o celular derrama o café; um tranco só, não", async ({ page, isMobile }) => {
    test.skip(!isMobile, "só em tela de toque");
    await expect.poll(() => figura(page)).toBe("caneca");
    await chacoalhar(page, 1);
    expect(await figura(page)).toBe("caneca");
    await page.waitForTimeout(1100);
    await chacoalhar(page, 4);
    expect(await figura(page)).toBe("derramada");
  });

  test("o site nunca pede permissão do sensor de movimento (no iPhone, vale só o deitar)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "só em tela de toque");
    await page.addInitScript(() => {
      window.pedidos = 0;
      DeviceMotionEvent.requestPermission = () => {
        window.pedidos++;
        return Promise.resolve("granted");
      };
    });
    await page.reload();
    await expect.poll(() => figura(page)).toBe("caneca");
    await page.locator("#inicio").click({ position: { x: 5, y: 5 } });
    await chacoalhar(page, 4);
    expect(await page.evaluate(() => window.pedidos)).toBe(0);
  });

  test("no computador, mudar o formato da janela ou trancos não derramam", async ({ page, isMobile }) => {
    test.skip(isMobile, "só no desktop");
    await page.setViewportSize({ width: 700, height: 1000 });
    await page.setViewportSize({ width: 1366, height: 800 });
    await chacoalhar(page, 4);
    await page.waitForTimeout(300);
    expect(await figura(page)).toBe("caneca");
  });

  test("o código Konami não faz mais nada", async ({ page }) => {
    for (const tecla of ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]) {
      await page.keyboard.press(tecla);
    }
    expect(await figura(page)).toBe("caneca");
  });

  test("cinco cliques no logo derramam o café", async ({ page }) => {
    const logo = page.locator(".header .logo a");
    for (let i = 0; i < 4; i++) await logo.click();
    expect(await figura(page)).toBe("caneca");
    await logo.click();
    expect(await figura(page)).toBe("derramada");
  });
});

test("o salmão é o único destaque, sem o verde-limão antigo", async ({ page }) => {
  await expect(page.locator(".cta-group .cta").first()).toHaveCSS("background-color", "rgb(255, 79, 94)");
  await expect(page.locator("#lang-toggle")).toHaveCSS("background-color", "rgb(255, 79, 94)");
  const limao = await page.evaluate(() =>
    [...document.querySelectorAll("*")].some((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.borderTopColor, s.outlineColor].some((c) => c.startsWith("rgb(231, 252, 0") || c.startsWith("rgba(231, 252, 0"));
    })
  );
  expect(limao).toBe(false);
});

test.describe("tema claro e escuro", () => {
  const tema = (page) => page.evaluate(() => document.documentElement.dataset.tema);

  test("na primeira visita segue o sistema, e o claro é a reserva", async ({ browser }) => {
    const casos = [
      ["dark", "escuro", "false", "#000000"],
      ["light", "claro", "true", "#f3ead7"],
      ["no-preference", "claro", "true", "#f3ead7"],
    ];
    for (const [esquema, esperado, pressionado, cor] of casos) {
      const contexto = await browser.newContext({ colorScheme: esquema });
      const pagina = await contexto.newPage();
      await pagina.goto("/");
      expect(await tema(pagina), `sistema ${esquema}`).toBe(esperado);
      await expect(pagina.locator("#tema-toggle")).toHaveAttribute("aria-pressed", pressionado);
      await expect(pagina.locator('meta[name="theme-color"]')).toHaveAttribute("content", cor);
      await contexto.close();
    }
  });

  test("acompanha o sistema ao vivo enquanto não há escolha salva", async ({ page }) => {
    expect(await tema(page)).toBe("claro");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute("data-tema", "escuro");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-tema", "claro");
  });

  test("a escolha salva vale mais que o sistema", async ({ page }) => {
    await ajuste(page, "#tema-toggle");
    expect(await tema(page)).toBe("escuro");
    // O sistema muda para claro: a escolha da pessoa fica.
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForTimeout(100);
    expect(await tema(page)).toBe("escuro");
    await page.reload();
    expect(await tema(page)).toBe("escuro");
  });

  test("o botão troca, salva a escolha e ajusta as cores", async ({ page }) => {
    expect(await tema(page)).toBe("claro");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(243, 234, 215)");
    // O salmão continua como fundo do botão; como texto, escurece para ter contraste.
    await expect(page.locator(".cta-group .cta").first()).toHaveCSS("background-color", "rgb(255, 79, 94)");
    await ajuste(page, "#tema-toggle");
    expect(await tema(page)).toBe("escuro");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#000000");

    await page.reload();
    expect(await tema(page)).toBe("escuro");
    await ajuste(page, "#tema-toggle");
    await page.reload();
    expect(await tema(page)).toBe("claro");
  });

  test("com o mouse em cima, o Fale Comigo continua salmão e legível nos dois temas", async ({ page, isMobile }) => {
    test.skip(isMobile, "toque não tem hover");
    const cta = page.locator(".cta-group .cta").first();
    for (const nome of ["claro", "escuro"]) {
      if ((await tema(page)) !== nome) await ajuste(page, "#tema-toggle");
      // Os botões entram de baixo da dobra. Um tempo fixo não basta num runner
      // lento: o hover pegaria o botão ainda parado lá embaixo e rolaria a página.
      await expect(page.locator(".cta-group")).toHaveClass(/aos-animate/);
      await page.locator(".conteudo-inicio").evaluate((e) =>
        Promise.all(
          e
            .getAnimations({ subtree: true })
            .filter((a) => a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished),
        ),
      );
      await cta.hover();
      await page.waitForTimeout(400); // fim da transição
      // Se o mouse foi buscar o botão escondido lá embaixo, a página rolou e a
      // barra sumiu. Uma rolagem curta até o botão já parado não a esconde.
      expect(await page.locator(".header").getAttribute("class"), "a barra continua à vista").not.toContain("header-oculto");
      const cores = await cta.evaluate((el) => {
        const rgb = (c) => c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
        const lum = ([r, g, b]) => {
          const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const fundo = rgb(getComputedStyle(el).backgroundColor);
        const texto = rgb(getComputedStyle(el.querySelector("span")).color);
        const seta = rgb(getComputedStyle(el.querySelector("svg")).stroke);
        const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        return { fundo, texto: razao(fundo, texto), seta: razao(fundo, seta) };
      });
      const [r, g, b] = cores.fundo;
      expect(r - Math.max(g, b), `tema ${nome}: fundo ${cores.fundo}`).toBeGreaterThan(100);
      expect(cores.texto, `tema ${nome}: contraste do texto`).toBeGreaterThan(4.5);
      expect(cores.seta, `tema ${nome}: contraste da seta`).toBeGreaterThan(4.5);
      await page.mouse.move(0, 0);
    }
  });

  test("sem violações de acessibilidade no tema escuro (axe)", async ({ page }) => {
    await ajuste(page, "#tema-toggle");
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });

  test("traduz o rótulo do botão", async ({ page }) => {
    await expect(page.locator("#tema-toggle")).toHaveAttribute("aria-label", "Tema claro");
    await ajuste(page, "#lang-toggle");
    await expect(page.locator("#tema-toggle")).toHaveAttribute("aria-label", "Light theme");
  });
});

test.describe("pontilhados", () => {
  test("cartões do Sobre com dados por trás", async ({ page }) => {
    await page.goto("/");
    const cartoes = page.locator(".sobre-destaques li");
    await expect(cartoes).toHaveCount(2);
    await expect(cartoes.nth(0).locator(".pontos i")).toHaveCount(8);
    await expect(cartoes.nth(1).locator(".pontos i")).toHaveCount(45);
    // Os pontos são decoração: o número e o texto continuam sendo o conteúdo.
    await expect(cartoes.locator(".pontos").first()).toHaveAttribute("aria-hidden", "true");
  });
});

test("Stack com os cartões completos e sem matriz para atualizar todo ano", async ({ page }) => {
  await expect(page.locator(".matriz-uso")).toHaveCount(0);
  const cartoes = page.locator("#skills .box-skills");
  await expect(cartoes).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await expect(cartoes.nth(i).locator("i.bi")).toHaveCount(1);
    expect(await cartoes.nth(i).locator(".skills-techs span").count()).toBeGreaterThan(0);
  }
});

test.describe("cabeçalho em vidro", () => {
  const cabecalho = (page) => page.locator(".header").boundingBox();

  test("é uma pílula baixa que não ocupa a largura toda", async ({ page, isMobile }) => {
    const caixa = await cabecalho(page);
    const largura = page.viewportSize().width;
    expect(caixa.height).toBeLessThanOrEqual(isMobile ? 64 : 72);
    expect(caixa.x).toBeGreaterThan(4);
    expect(caixa.x + caixa.width).toBeLessThan(largura - 4);
    const raio = await page.locator(".header").evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
    expect(raio).toBeGreaterThanOrEqual(caixa.height / 2 - 1);
  });

  test("some ao descer e volta ao subir", async ({ page }) => {
    await page.mouse.move(5, 400);
    await page.evaluate(() => window.scrollTo({ top: 1200, behavior: "instant" }));
    await page.evaluate(() => window.scrollTo({ top: 1600, behavior: "instant" }));
    await expect(page.locator(".header")).toHaveClass(/header-oculto/);
    await expect.poll(async () => (await cabecalho(page)).y + (await cabecalho(page)).height).toBeLessThanOrEqual(0);
    await page.evaluate(() => window.scrollTo({ top: 1400, behavior: "instant" }));
    await expect(page.locator(".header")).not.toHaveClass(/header-oculto/);
    await expect.poll(async () => (await cabecalho(page)).y).toBeGreaterThanOrEqual(0);
  });

  test("não some com o menu aberto nem com o foco nele", async ({ page, isMobile }) => {
    if (isMobile) {
      await page.locator("#menuToggleLabel").click();
    } else {
      await page.keyboard.press("Tab");
      await page.locator(".nav-desktop a").first().focus();
    }
    await page.evaluate(() => window.scrollTo({ top: 1200, behavior: "instant" }));
    await page.evaluate(() => window.scrollTo({ top: 1600, behavior: "instant" }));
    await page.waitForTimeout(200);
    await expect(page.locator(".header")).not.toHaveClass(/header-oculto/);
  });

  test("no celular, tema e idioma ficam dentro do menu", async ({ page, isMobile }) => {
    test.skip(!isMobile, "no desktop eles ficam na barra");
    await expect(page.locator("#tema-toggle")).toBeHidden();
    await expect(page.locator("#lang-toggle")).toBeHidden();
    await page.locator("#menuToggleLabel").click();
    await expect(page.locator("#tema-toggle")).toBeVisible();
    await expect(page.locator("#lang-toggle")).toBeVisible();
    await page.locator("#tema-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-tema", "escuro");
    // O menu continua aberto para trocar o idioma também.
    await expect(page.locator("#menuToggle")).toBeChecked();
  });

  test("no celular, os ajustes só aparecem depois que o menu cobre o pé da tela", async ({ page, isMobile }) => {
    test.skip(!isMobile, "no desktop eles ficam na barra");
    const estado = () =>
      page.evaluate(() => {
        const a = document.querySelector(".ajustes");
        const s = getComputedStyle(a);
        return {
          visivel: s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0.05,
          pe: a.getBoundingClientRect().bottom,
          menu: document.querySelector(".menu-aberto").getBoundingClientRect().bottom,
        };
      });
    await page.locator("#menuToggleLabel").click();
    // Logo depois do toque, o painel ainda está descendo: os botões não podem
    // aparecer soltos por cima da página.
    for (let k = 0; k < 6; k++) {
      const e = await estado();
      if (e.visivel) expect(e.menu, `quadro ${k}`).toBeGreaterThanOrEqual(e.pe);
      await page.waitForTimeout(40);
    }
    await expect(page.locator("#tema-toggle")).toBeVisible();
    await expect.poll(async () => (await estado()).visivel).toBe(true);
    // Fechando, eles saem junto com o menu.
    await page.locator("#menuToggleLabel").click();
    await expect(page.locator("#tema-toggle")).toBeHidden();
  });
});

test("todos os títulos de seção seguem o mesmo estilo", async ({ page }) => {
  const estilos = await page.evaluate(() =>
    ["sobre", "skills", "experiencia", "apps", "contato"].map((id) => {
      const s = getComputedStyle(document.querySelector(`section#${id} h2`));
      return `${s.fontFamily.split(",")[0]} ${s.fontWeight} ${s.fontSize}`;
    })
  );
  expect(new Set(estilos).size, estilos.join(" | ")).toBe(1);
  // A saudação continua no Sobre, como abertura do texto.
  await expect(page.locator("#sobre .sobre-saudacao")).toHaveText(/Olá, me chamo Pedro/);
});

test("botões e campos usam as fontes do site, nunca a do navegador", async ({ page }) => {
  // <button> e <input> não herdam a fonte por padrão e caem em Arial.
  const fontes = await page.evaluate(() =>
    [...document.querySelectorAll("button, input:not([type=checkbox]):not([type=hidden]), textarea, select")].map(
      (e) => `${e.id || e.className || e.name || e.tagName}: ${getComputedStyle(e).fontFamily}`
    )
  );
  const doSite = /Satoshi|ClashGrotesk|JetBrains Mono/;
  expect(fontes.filter((f) => !doSite.test(f))).toEqual([]);
});

test("topo, seções e rodapé começam no mesmo eixo à esquerda", async ({ page, isMobile }) => {
  test.skip(isMobile, "no celular tudo já encosta na mesma margem");
  for (const largura of [1366, 1920]) {
    await page.setViewportSize({ width: largura, height: 900 });
    const bordas = await page.evaluate(() => {
      // offsetLeft ignora transform: as animações de entrada (AOS) deslocam
      // o que ainda não apareceu.
      const esquerda = (seletor) => {
        let x = 0;
        for (let e = document.querySelector(seletor); e; e = e.offsetParent) x += e.offsetLeft;
        return Math.round(x);
      };
      const r = { topo: esquerda("#welcome"), rodape: esquerda(".footer > *") };
      for (const id of ["sobre", "skills", "experiencia", "apps", "contato"]) {
        r[`${id} (título)`] = esquerda(`section#${id} h2`);
        r[`${id} (ficha)`] = esquerda(`section#${id} .ficha-secao`);
      }
      return r;
    });
    const base = bordas.topo;
    const fora = Object.entries(bordas).filter(([, x]) => Math.abs(x - base) > 2);
    expect(fora, `em ${largura}px, eixo em ${base}px`).toEqual([]);
  }
});

test("cada seção tem um título só, sem letreiro repetido", async ({ page }) => {
  await expect(page.locator("#headline-scroll, .headline-scroll")).toHaveCount(0);
  for (const id of ["sobre", "skills", "experiencia", "apps", "contato"]) {
    await expect(page.locator(`section#${id} h2`)).toHaveCount(1);
  }
});

test.describe("cada dado num lugar só", () => {
  for (const idioma of ["pt", "en"]) {
    test(`anos e empresas não se repetem (${idioma})`, async ({ page }) => {
      if (idioma === "en") await ajuste(page, "#lang-toggle");
      // Anos de experiência: só no cartão do Sobre.
      for (const chave of ["intro_text", "experiences_subtitle", "ficha_sobre"]) {
        await expect(page.locator(`[data-i18n=${chave}]`)).not.toHaveText(/\b5\b|2019/);
      }
      // Quantas empresas: só na etiqueta da Experiência, que fica do lado da lista.
      await expect(page.locator("[data-i18n=stat_companies]")).toHaveCount(0);
      await expect(page.locator("[data-i18n=ficha_experiencia]")).toHaveText(/6/);
    });
  }
});

test.describe("rodapé enxuto", () => {
  test("só assinatura e o bloco agora, sem repetir menu e redes", async ({ page }) => {
    const rodape = page.locator("footer");
    await expect(rodape.locator("nav")).toHaveCount(0);
    await expect(rodape.locator("a[href*='github.com'], a[href*='linkedin.com']")).toHaveCount(0);
    await expect(rodape.locator("img")).toHaveCount(0);
    await expect(rodape.locator(".rodape-agora")).toBeVisible();
    await expect(rodape).toContainText(/© \d{4} Pedro Léda/);
    // As redes continuam no Contato.
    await expect(page.locator("#contato a[href*='github.com']")).toHaveCount(1);
  });

  // Horários em João Pessoa (UTC−3). 2 de dezembro de 2026 é uma quarta.
  for (const [quando, status, en] of [
    ["2026-12-02T15:00:00-03:00", "programando", "coding"],
    ["2026-12-02T02:30:00-03:00", "dormindo", "asleep"],
    ["2026-12-06T15:00:00-03:00", "café", "coffee"],
    ["2026-12-02T20:00:00-03:00", "café", "coffee"],
  ]) {
    test(`agora: ${quando.slice(0, 16)} mostra ${status}`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(quando));
      await page.goto("/");
      const agora = page.locator(".rodape-status:not([hidden])");
      await expect(agora).toHaveCount(1);
      await expect(agora).toContainText(status);
      await ajuste(page, "#lang-toggle");
      await expect(agora).toContainText(en);
    });
  }
});

test("no celular baixo, os ajustes do menu não encostam nos links", async ({ page, isMobile }) => {
  test.skip(!isMobile, "o menu sanduíche só aparece no celular");
  // Tela baixa como a do iPhone com as barras do navegador à vista.
  await page.setViewportSize({ width: 390, height: 560 });
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00"));
  await page.goto("/");
  await page.locator("#menuToggleLabel").click();
  await page.waitForTimeout(700);
  const caixas = await page.evaluate(() => {
    const r = (el) => el.getBoundingClientRect();
    const ajustes = [...document.querySelectorAll(".ajustes > *:not([hidden])")].map(r);
    const links = [...document.querySelectorAll(".nav-menu a")].map(r);
    return { ajustes, links, altura: innerHeight };
  });
  const topoAjustes = Math.min(...caixas.ajustes.map((c) => c.top));
  const fimLinks = Math.max(...caixas.links.map((c) => c.bottom));
  expect(fimLinks).toBeLessThan(topoAjustes - 8);
  expect(Math.min(...caixas.links.map((c) => c.top))).toBeGreaterThan(56);
  expect(Math.max(...caixas.ajustes.map((c) => c.bottom))).toBeLessThanOrEqual(caixas.altura);
  // Os botões não se encostam.
  const ordenados = caixas.ajustes.sort((a, b) => a.left - b.left);
  for (let i = 1; i < ordenados.length; i++) expect(ordenados[i].left).toBeGreaterThanOrEqual(ordenados[i - 1].right + 6);
});

test("enquanto envia, o botão mostra só o carregando", async ({ page }) => {
  const carregando = page.locator("#submitBtn .btn-loading");
  await expect(carregando).toBeHidden();
  let liberar;
  await page.route("https://formspree.io/**", async (rota) => {
    await new Promise((r) => (liberar = r));
    await rota.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.locator("#contactForm [name=nome]").fill("Pessoa");
  await page.locator("#contactForm [type=email]").fill("pessoa@exemplo.com");
  await page.locator("#contactForm textarea").fill("Oi");
  await page.locator("#submitBtn").click();
  await expect(carregando).toBeVisible();
  await expect(page.locator("#submitBtn .btn-text")).toBeHidden();
  liberar();
  await expect(carregando).toBeHidden();
  await expect(page.locator("#submitBtn .btn-text")).toBeVisible();
});

test("enviar o formulário de novo troca o aviso em vez de empilhar outro", async ({ page }) => {
  // Nome de uma letra passa pelo "required" do navegador, mas não pela
  // validação do site, que mostra um aviso; o segundo envio, antes de o
  // primeiro sumir, deve trocar o aviso, não somar.
  await page.locator("#contactForm [name=nome]").fill("A");
  await page.locator("#contactForm [type=email]").fill("pessoa@exemplo.com");
  await page.locator("#contactForm textarea").fill("Oi");
  const enviar = page.locator("#submitBtn");
  await enviar.click();
  await expect(page.locator(".form-feedback")).toHaveCount(1);
  await enviar.click();
  // Conta na hora: o aviso some sozinho em 5 s e esconderia o empilhamento.
  expect(await page.locator(".form-feedback").count()).toBe(1);
});

test.describe("estatísticas (Umami)", () => {
  const eventos = (page) => page.evaluate(() => window.eventosUmami || []);
  const nomes = async (page) => (await eventos(page)).map((e) => e.nome);

  for (const pagina of ["/", "/404.html"]) {
    test(`o script do Umami em ${pagina}: sem travar a página, só no domínio do site e respeitando o não rastrear`, async ({ page }) => {
      await page.goto(pagina);
      const script = page.locator('script[src="https://cloud.umami.is/script.js"]');
      await expect(script).toHaveCount(1);
      await expect(script).toHaveAttribute("data-website-id", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      // Rodar localmente ou nos testes não conta visita.
      await expect(script).toHaveAttribute("data-domains", "pedrinholeda.github.io");
      await expect(script).toHaveAttribute("data-do-not-track", "true");
      // async: um Umami lento ou bloqueado não segura o resto do site.
      expect(await script.evaluate((s) => s.async)).toBe(true);
    });
  }

  test("conta cliques no Fale Comigo, em Ver experiências, nas lojas e nas redes", async ({ page }) => {
    // Só o evento interessa: nenhum clique sai da página.
    await page.evaluate(() => window.addEventListener("click", (e) => e.preventDefault(), true));
    const clicar = (seletor) =>
      page.locator(seletor).first().evaluate((el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await clicar(".cta");
    await clicar(".cta-secondary");
    await clicar('a[href*="apps.apple.com/br/app/livelo"]');
    await clicar('a[href*="play.google.com"][href*="natura"]');
    await clicar('a[href*="linkedin.com"]');
    await clicar('a[href*="github.com/pedrinholeda"]');
    expect(await eventos(page)).toEqual([
      { nome: "fale-comigo" },
      { nome: "ver-experiencias" },
      { nome: "loja", dados: { app: "Livelo", loja: "App Store" } },
      { nome: "loja", dados: { app: "Natura", loja: "Google Play" } },
      { nome: "rede", dados: { rede: "linkedin" } },
      { nome: "rede", dados: { rede: "github" } },
    ].map((e) => (e.dados ? e : { nome: e.nome, dados: undefined })));
  });

  test("conta troca de tema e de idioma", async ({ page }) => {
    await ajuste(page, "#tema-toggle");
    await ajuste(page, "#lang-toggle");
    await expect.poll(() => eventos(page)).toEqual([
      { nome: "tema", dados: { para: "escuro" } },
      { nome: "idioma", dados: { para: "en" } },
    ]);
  });

  test("conta os easter eggs achados", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!window.asciiHero.caixa)).toBe(true);
    const logo = page.locator(".header .logo a");
    for (let i = 0; i < 5; i++) await logo.click();
    await page.evaluate(() => document.querySelector("#inicio").dispatchEvent(new CustomEvent("caneca-segurada", { bubbles: true })));
    await page.locator(".cracha").click();
    const achados = async () => (await eventos(page)).filter((e) => e.nome === "easter-egg").map((e) => e.dados.qual);
    await expect.poll(achados).toEqual(["cafe-derramado", "segurar-caneca", "cracha"]);
  });

  test("conta o formulário enviado, sem mandar o que a pessoa escreveu", async ({ page }) => {
    await page.route("https://formspree.io/**", (rota) => rota.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await page.locator("#contactForm [name=nome]").fill("Pessoa");
    await page.locator("#contactForm [type=email]").fill("pessoa@exemplo.com");
    await page.locator("#contactForm textarea").fill("Oi");
    await page.locator("#submitBtn").click();
    await expect.poll(() => nomes(page)).toContain("formulario-enviado");
    expect(JSON.stringify(await eventos(page))).not.toMatch(/Pessoa|pessoa@exemplo|Oi/);
  });

  test("evento antes de o Umami carregar não se perde", async ({ page }) => {
    let liberar;
    await page.unroute(UMAMI);
    await page.route(UMAMI, async (rota) => {
      await new Promise((r) => (liberar = r));
      await dubleUmami(rota);
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".cta").first().evaluate((el) => {
      el.addEventListener("click", (e) => e.preventDefault());
      el.click();
    });
    expect(await eventos(page)).toEqual([]);
    await expect.poll(() => typeof liberar).toBe("function");
    liberar();
    await expect.poll(() => nomes(page)).toEqual(["fale-comigo"]);
  });
});
