import { defineConfig, devices } from '@playwright/test';

/**
 * Configuração pensada para acompanhar o teste no navegador.
 *
 * - headless: false  -> a janela do Chromium fica visível o tempo todo.
 * - slowMo: 1300     -> ~1,3 s entre cada ação (clique, fill, navegação),
 *                       para a tela acompanhar o roteiro com calma.
 * - workers: 1       -> uma janela só, um passo por vez.
 *
 * Os servidores (API na 4000 e web na 5173) sobem automaticamente; se você já
 * estiver com "npm run dev" aberto, eles são reaproveitados.
 */
export default defineConfig({
  testDir: './tests',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    headless: false,
    launchOptions: { slowMo: 1300 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npm run dev -w api',
      url: 'http://localhost:4000/api/health',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'npm run dev -w web',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
