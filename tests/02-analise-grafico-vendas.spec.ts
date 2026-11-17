import { expect, test, type Page } from '@playwright/test';

/**
 * Análise do gráfico de vendas (LES Etapa 3).
 *
 * Etapas, na ordem do roteiro:
 *   1. consulta de uma categoria em um período válido;
 *   2. comparação de duas ou mais categorias no mesmo período;
 *   3. resultado em gráfico de linhas, em reais, agrupado por mês;
 *   4. alteração do início e do fim do período, gerando novo resultado;
 *   5. acesso permitido ao administrador e negado aos demais perfis.
 *
 * Valores esperados calculados a partir do seed (somente itens de pedidos
 * ENTREGUE, que é o que a API contabiliza):
 *   2026-01..2026-06 -> total R$ 21.524,20 | Xbox R$ 5.406,40
 *                       PlayStation R$ 7.396,40 | Nintendo Switch R$ 8.721,40
 *   2026-04..2026-06 -> total R$ 11.124,60
 *   2026-04..2026-08 -> total R$ 18.426,00
 *
 * Para repetir com dados limpos: npm run db:reset
 */

const ADMIN = { email: 'admin@demo.com', password: 'Admin@123' };
const CLIENT = { email: 'cliente@demo.com', password: 'Senha@123' };

async function login(page: Page, user: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(user.email);
  await page.getByTestId('login-password').fill(user.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('catalog-title')).toBeVisible();
}

// Pausa só para leitura da tela; quem sincroniza com o sistema são as asserções.
async function pausa(page: Page, ms = 1200) {
  await page.waitForTimeout(ms);
}

async function abrirGrafico(page: Page) {
  await page.goto('/admin/vendas');
  const grafico = page.getByTestId('sales-chart');
  await expect(grafico).toBeVisible();
  await grafico.scrollIntoViewIfNeeded();
  await pausa(page);
}

async function revelarGrafico(page: Page) {
  const grafico = page.getByTestId('sales-chart');
  await grafico.scrollIntoViewIfNeeded();
  await expect(grafico).toBeVisible();
  await pausa(page);
}

async function selecionarPeriodo(page: Page, inicio: string, fim: string) {
  const [anoInicio, mesInicio] = inicio.split('-');
  const [anoFim, mesFim] = fim.split('-');
  await page.getByTestId('sales-start-year').selectOption(anoInicio);
  await page.getByTestId('sales-start-month').selectOption(String(Number(mesInicio)));
  await page.getByTestId('sales-end-year').selectOption(anoFim);
  await page.getByTestId('sales-end-month').selectOption(String(Number(mesFim)));
}

async function pontosPorLinha(page: Page) {
  return page.locator('.sales-chart__frame polyline').evaluateAll((linhas) =>
    linhas.map((linha) => (linha.getAttribute('points') ?? '').trim().split(/\s+/).length),
  );
}

function itemDaLegenda(page: Page, categoria: string) {
  return page.getByTestId('sales-chart-legend').locator('li').filter({ hasText: categoria });
}

test('análise do gráfico: categorias, período, reais por mês e acesso restrito', async ({ page }) => {
  await login(page, ADMIN);

  await test.step('1. Consulta uma única categoria em um período válido', async () => {
    await abrirGrafico(page);
    await selecionarPeriodo(page, '2026-01', '2026-06');
    await page.getByTestId('sales-category-nintendo-switch').uncheck();
    await page.getByTestId('sales-category-playstation').uncheck();

    await expect(page.getByTestId('sales-buckets')).toHaveText('6');
    await expect(page.getByTestId('sales-orders')).toHaveText('18');
    await expect(page.getByTestId('sales-total')).toHaveText('R$ 5.406,40');
    await expect(page.locator('.sales-chart__frame polyline')).toHaveCount(1);
    await expect(itemDaLegenda(page, 'Xbox')).toHaveCount(1);
    await expect(itemDaLegenda(page, 'Xbox').locator('strong')).toHaveText('R$ 5.406,40');

    await revelarGrafico(page);
  });

  await test.step('2. Compara as três categorias no mesmo período', async () => {
    await page.getByTestId('sales-category-playstation').check();
    await page.getByTestId('sales-category-nintendo-switch').check();

    await expect(page.getByTestId('sales-total')).toHaveText('R$ 21.524,20');
    await expect(page.getByTestId('sales-orders')).toHaveText('54');
    await expect(page.locator('.sales-chart__frame polyline')).toHaveCount(3);
    await expect(page.getByTestId('sales-chart-legend').locator('li')).toHaveCount(3);
    await expect(itemDaLegenda(page, 'Xbox').locator('strong')).toHaveText('R$ 5.406,40');
    await expect(itemDaLegenda(page, 'PlayStation').locator('strong')).toHaveText('R$ 7.396,40');
    await expect(itemDaLegenda(page, 'Nintendo Switch').locator('strong')).toHaveText('R$ 8.721,40');

    await revelarGrafico(page);
  });

  await test.step('3. Gráfico de linhas em reais, agrupado por mês', async () => {
    await expect(page.getByTestId('sales-chart').locator('svg')).toHaveAttribute(
      'aria-label',
      /em reais, agrupado por mês\/ano/,
    );

    const rotulos = await page.locator('.sales-chart__axis-label').allTextContents();
    expect(rotulos).toContain('jan/2026');
    expect(rotulos).toContain('jun/2026');
    const rotulosEmReais = rotulos.filter((rotulo) => /^R\$\s/.test(rotulo));
    expect(rotulosEmReais.length).toBeGreaterThanOrEqual(2);

    expect(await pontosPorLinha(page)).toEqual([6, 6, 6]);

    // Passa o mouse por um ponto de cada linha em março/2026 para ver o tooltip.
    const março = [
      { slug: 'xbox', nome: 'Xbox', valor: '689,40' },
      { slug: 'playstation', nome: 'PlayStation', valor: '969,40' },
      { slug: 'nintendo-switch', nome: 'Nintendo Switch', valor: '1.749,40' },
    ];
    for (const ponto of março) {
      await page.getByTestId(`sales-point-${ponto.slug}-2026-03`).hover();
      const tooltip = page.getByTestId('sales-tooltip');
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toContainText(ponto.nome);
      await expect(tooltip).toContainText(
        new RegExp(`mar/2026\\s*·\\s*R\\$\\s*${ponto.valor}`),
      );
      await pausa(page, 900);
    }

    await page.mouse.move(5, 5);
    await expect(page.getByTestId('sales-tooltip')).toHaveCount(0);
    await pausa(page, 600);
  });

  await test.step('4. Alterar o início e o fim gera um novo resultado', async () => {
    // Muda só o mês inicial: janeiro..junho vira abril..junho (3 meses).
    await page.getByTestId('sales-start-month').selectOption('4');
    await expect(page.getByTestId('sales-buckets')).toHaveText('3');
    await expect(page.getByTestId('sales-orders')).toHaveText('27');
    await expect(page.getByTestId('sales-total')).toHaveText('R$ 11.124,60');
    await expect(
      page.locator('.sales-chart__axis-label').filter({ hasText: 'abr/2026' }),
    ).toBeVisible();
    await expect(
      page.locator('.sales-chart__axis-label').filter({ hasText: 'jan/2026' }),
    ).toHaveCount(0);
    expect(await pontosPorLinha(page)).toEqual([3, 3, 3]);
    await revelarGrafico(page);

    // Agora muda o mês final: abril..junho vira abril..agosto (5 meses).
    await page.getByTestId('sales-end-month').selectOption('8');
    await expect(page.getByTestId('sales-buckets')).toHaveText('5');
    await expect(page.getByTestId('sales-orders')).toHaveText('45');
    await expect(page.getByTestId('sales-total')).toHaveText('R$ 18.426,00');
    await expect(
      page.locator('.sales-chart__axis-label').filter({ hasText: 'ago/2026' }),
    ).toBeVisible();
    expect(await pontosPorLinha(page)).toEqual([5, 5, 5]);
    await expect(itemDaLegenda(page, 'Xbox').locator('strong')).toHaveText('R$ 4.907,00');

    await revelarGrafico(page);
  });

  await test.step('5. Acesso permitido ao administrador e negado ao cliente', async () => {
    // Confirma que o administrador está na área restrita.
    await expect(page.getByRole('heading', { name: 'Histórico de vendas' })).toBeVisible();
    await pausa(page);

    // Sai e entra como cliente. O app guarda a página de origem: ao entrar,
    // o cliente volta direto para /admin/vendas e vê o bloqueio.
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page.getByTestId('login-submit')).toBeVisible();
    await page.getByTestId('login-email').fill(CLIENT.email);
    await page.getByTestId('login-password').fill(CLIENT.password);
    await page.getByTestId('login-submit').click();

    await expect(page.getByRole('heading', { name: 'Acesso restrito' })).toBeVisible();
    await expect(page.getByTestId('sales-chart')).toHaveCount(0);

    // Pausa final para ler a tela antes de fechar a janela.
    await pausa(page, 3000);
  });
});
