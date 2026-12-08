# Portfólio — Pedro Leda

Portfólio pessoal focado em desenvolvimento mobile (React Native, Flutter, iOS). HTML, CSS e JavaScript.

## Funcionalidades

- Identidade "ficha técnica": etiquetas de seção e cantos de registro; o rodapé tem só a assinatura com código de barras e um bloco "agora" com a hora de João Pessoa e um palpite do que o Pedro está fazendo (`assets/js/footer.js`)
- Topo vivo (`assets/js/asciiHero.js`): uma caneca de café em 3D desenhada em caracteres e o vapor dela, em partículas soltas sobre uma névoa leve, com uma "piscina calma" atrás do texto. Cada célula da caneca tem um fundo pintado com o tom da luz (grafite no tema claro, cinza no escuro) e a letra por cima como textura, para a forma ler como volume nos dois temas; as células crescem com a largura da tela. O cursor arrasta o vapor e deixa um rastro de glifos, clicar abre uma onda e clicar no café mexe a espuma. No celular a caneca fica abaixo dos botões, encolhendo para caber no espaço que sobra, e o vapor sobe por trás do texto; com "reduzir movimento", fica parada. As técnicas de desenho vêm do [ascii-sharks](https://github.com/stackedlol/ascii-sharks) (MIT)
- Micrográficos de pontos: anos e downloads nos cartões do Sobre; fundo pontilhado no topo
- Crachá pendurado no Sobre (`assets/js/badge.js`): fita impressa com mosquetão; dá para puxar e soltar (o cartão inclina em 3D e o plástico reflete), e clicar ou apertar Enter para virar e ver a assinatura no verso
- Voltar ao topo em forma de estilingue (`assets/js/backToTop.js`): aparece ao subir a página ou perto do fim; clique e teclado funcionam como sempre, e puxar e soltar lança a página para o topo
- Página 404 com um buraco negro em caracteres (`404.html`, `assets/js/blackHole.js`) que engole o endereço que não existe, e um botão de volta ao início
- Alguns segredos espalhados pelo site (`assets/js/easterEggs.js`); a primeira dica está no console do navegador
- Neve de Natal opcional, com botão que só aparece de 1 a 26 de dezembro (período em `assets/js/snow.js`)
- Tema que segue o sistema (claro quando o sistema não diz nada) e acompanha a troca ao vivo; o botão do cabeçalho troca e guarda a escolha, que passa a valer mais que o sistema (`assets/js/theme.js`); as cores ficam em tokens no `:root` de `assets/css/style.css`
- Cabeçalho em pílula de vidro que some ao descer e volta ao subir (`assets/js/header.js`); no celular mostra só o logo e o menu, e tema, idioma e neve ficam dentro do menu
- Design responsivo (mobile e desktop)
- Carrossel dos apps em produção, com ícones, números e links para App Store e Google Play
- Formulário de contato (Formspree)
- Estatísticas de visita sem cookies com o [Umami](https://umami.is): visitas, origem, aparelho e tempo de visita, mais eventos como Fale Comigo, lojas, redes, tema, idioma, formulário enviado e easter eggs achados (`assets/js/estatisticas.js`). Só conta no domínio do site, respeita o "não rastrear" do navegador e nunca envia o que a pessoa escreve
- Internacionalização (PT/EN)
- SEO e acessibilidade

## Configuração

1. **Formspree** — Crie um formulário em [formspree.io](https://formspree.io) e substitua o `action` no `index.html`
2. **Umami** — Crie o site em [cloud.umami.is](https://cloud.umami.is) e troque o `data-website-id` do script do Umami no `<head>` do `index.html` e do `404.html` (o ID é público, não é segredo)
3. **Personalização** — Atualize imagens, textos e links em `index.html`; as traduções PT/EN ficam em `assets/js/i18n.js`
4. **Cores** — Variáveis CSS em `assets/css/style.css`: `:root` para o tema escuro e `:root[data-tema="claro"]` para o claro
5. **Ícones** — Só os ícones usados ficam em `assets/css/icons.css`, como SVG do [Bootstrap Icons](https://icons.getbootstrap.com). Para usar um novo, copie o SVG dele para uma classe `.bi-nome` no mesmo formato

## Estrutura

```
index.html, 404.html   páginas
assets/css/            style.css (site), 404.css, fonts.css, icons.css
assets/js/             um script por recurso (badge.js, snow.js, i18n.js...)
assets/vendor/         bibliotecas de terceiros (AOS), sem mexer
assets/fonts/          fontes servidas pelo próprio site
assets/img/            logos/ das empresas, apps/ com os ícones dos apps
tests/site.spec.js     testes de ponta a ponta
```

Nomes de arquivo em inglês: scripts em camelCase (`backToTop.js`) e imagens em kebab-case (`logo-white.png`). Textos, comentários e classes do CSS seguem em português.

## Desenvolvimento

O site não tem build. O Node só serve para as verificações:

```bash
npm install
npx playwright install chromium
npm run serve       # http://localhost:4173
npm run lint:html   # valida o index.html e o 404.html (html-validate)
npm test            # testes de ponta a ponta (Playwright, desktop e celular)
```

O CI (`.github/workflows/ci.yml`) roda essas verificações em todo PR e checa os links do site com o [lychee](https://lychee.cli.rs) (configuração em `lychee.toml`). Os links também são checados toda segunda, para pegar link de loja que quebrou sem ninguém mexer no site.

## Deploy

**GitHub Pages:** Push para o repositório → Settings → Pages → branch `master`

**Netlify:** Conecte o repositório (sem build necessário)

---

Desenvolvido por Pedro Leda

## Licença

Fontes: Clash Grotesk e Satoshi (Fontshare) e JetBrains Mono (SIL OFL 1.1, ver `assets/fonts/JetBrainsMono-OFL.txt`).



[MIT](LICENSE)
