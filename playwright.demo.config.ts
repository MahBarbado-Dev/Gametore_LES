import baseConfig from './playwright.config';

/**
 * Modo demonstração do roteiro de vendas (LES Etapa 3).
 *
 * Dois comandos usam esta configuração:
 *   npm run test:demo          -> abre a janela lateral do Playwright (UI mode),
 *                                 com a lista de cenários, o check de cada etapa
 *                                 e o "time travel" mostrando a tela a cada passo.
 *   npm run test:demo:browser  -> abre o Chromium visível e desacelerado.
 *
 * A configuração marca metadata.demo = true para que os testes insiram pausas de
 * apresentação e rolem o gráfico para a área visível a cada consulta.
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
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      ...baseConfig.use?.launchOptions,
      slowMo: 1500,
    },
    trace: 'on-first-retry',
  },
};
