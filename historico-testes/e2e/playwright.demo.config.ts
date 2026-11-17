import { devices } from '@playwright/test';
import baseConfig from './playwright.config';

/**
 * Modo demonstração do roteiro de vendas (LES Etapa 3).
 *
 * Dois comandos usam esta configuração:
 *   npm run test:demo          -> abre a janela lateral do Playwright (UI mode),
 *                                 com a lista de cenários, o check de cada etapa
 *                                 e o "time travel" mostrando a tela a cada passo.
 *   npm run test:demo:browser  -> abre o Chromium visível, em tela cheia e desacelerado.
 *
 * A configuração marca metadata.demo = true para que os testes insiram pausas de
 * apresentação e rolem o gráfico para a área visível a cada consulta.
 *
 * Tela cheia: o viewport fica null (a página usa o tamanho real da janela) e o
 * Chromium abre com --start-maximized. As opções ficam no projeto porque o
 * devices['Desktop Chrome'] da configuração base define um viewport fixo que,
 * em nível de projeto, sobrescreveria o use global. O deviceScaleFactor precisa
 * ser undefined: o Playwright não aceita deviceScaleFactor com viewport null.
 */
export default {
  ...baseConfig,
  testMatch: /sales\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  metadata: { demo: true },
  use: {
    ...baseConfig.use,
    headless: false,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: null,
        deviceScaleFactor: undefined,
        launchOptions: {
          slowMo: 1500,
          args: ['--start-maximized'],
        },
      },
    },
  ],
};
