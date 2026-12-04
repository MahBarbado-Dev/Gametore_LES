import { defineConfig } from '@playwright/test';

/**
 * Configuração das demonstrações para apresentação.
 *
 * - Firefox em modo quiosque (-kiosk): a janela ocupa a tela inteira, sem as
 *   barras do navegador, e o conteúdo se adapta ao tamanho real do monitor.
 * - viewport: null faz a página acompanhar a janela (nada de largura fixa).
 * - slowMo: 1,3 s entre as ações, além das pausas e da digitação do roteiro.
 *
 * Comandos:
 *   npm run test:venda        fluxo completo de venda
 *   npm run test:cliente      cadastro de cliente no admin e login com a nova conta
 *   npm run test:venda-troca  fluxo completo de venda e troca (3 cartões e cupom)
 *   npm run test:troca        somente o fluxo de troca de itens
 *   npm run test:grafico      gráfico de vendas: período e filtro por plataforma
 *   npm run test:assistente   assistente com IA: sugestão e recusa fora do escopo
 *   npm run test:ui:demo      painel para escolher o roteiro, com o navegador em
 *                             tela cheia (o painel fica atrás do quiosque durante
 *                             a execução; use Alt+Tab para voltar a ele)
 *
 * O modo quiosque abre no monitor principal do Windows. Para apresentar em
 * outro monitor, espelhe a tela ou defina o monitor da apresentação como
 * principal antes de rodar.
 *
 * Para sair antes do fim, use Alt+F4. O Playwright fecha o navegador sozinho
 * ao terminar.
 *
 * Na primeira máquina, instale o Firefox usado pelo Playwright:
 *   npx playwright install firefox
 */
export default defineConfig({
  testDir: './tests',
  testMatch: [
    '01-venda-fluxo-completo.spec.ts',
    '02-novo-cliente.spec.ts',
    '03-venda-e-troca.spec.ts',
    '04-troca-de-itens.spec.ts',
    '05-grafico-vendas.spec.ts',
    '06-assistente-ia.spec.ts',
  ],
  timeout: 360_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    headless: false,
    viewport: null,
    launchOptions: {
      slowMo: 1300,
      args: ['-kiosk'],
    },
  },
  projects: [
    {
      name: 'firefox',
      use: { browserName: 'firefox' },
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
