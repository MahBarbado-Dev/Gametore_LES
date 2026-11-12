import baseConfig from './playwright.config';

/**
 * Modo demonstração: abre o Chromium visível e desacelera cada ação para a
 * apresentação do roteiro de vendas ao professor.
 *
 * Uso:
 *   npm run db:reset
 *   npm run test:demo
 */
export default {
  ...baseConfig,
  testMatch: /sales\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    ...baseConfig.use,
    headless: false,
    launchOptions: {
      ...baseConfig.use?.launchOptions,
      slowMo: 800,
    },
    trace: 'on-first-retry',
  },
};
