// Testes de ponta a ponta do site servido localmente.
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "tests",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Sistema em modo claro: o site segue o sistema, então os testes partem do
  // tema claro. Os testes de tema trocam o esquema quando precisam.
  use: { baseURL: "http://localhost:4173", colorScheme: "light" },
  webServer: {
    command: "npm run serve",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 800 } } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
});
