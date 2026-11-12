import { expect, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import { login } from './helpers';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: `file:${path.resolve(process.cwd(), 'api/prisma/dev.db').split(path.sep).join('/')}`,
    },
  },
});

const ADMIN = { email: 'admin@demo.com', password: 'Admin@123' };
const CLIENT = { email: 'cliente@demo.com', password: 'Senha@123' };
const CATEGORY_SLUGS = ['xbox', 'playstation', 'nintendo-switch'];

test.describe.configure({ mode: 'serial' });

// Ativado apenas pela configuração de demonstração (metadata.demo). Fora dela os
// testes rodam rápidos e sem pausas, como na suíte E2E normal.
let demoMode = false;

test.beforeEach(async ({}, testInfo) => {
  demoMode = testInfo.config.metadata?.demo === true;
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

// Pausa de apresentação: dá tempo de o professor ler a tela antes do próximo passo.
async function presentPause(page: Page, ms = 1500) {
  if (demoMode) await page.waitForTimeout(ms);
}

// Rola o gráfico para a área visível e pausa, para que a mudança de período ou de
// categoria fique claramente refletida na tela (e não fora da área visível).
async function revealChart(page: Page, ms = 1800) {
  const chart = page.getByTestId('sales-chart');
  await chart.scrollIntoViewIfNeeded();
  await expect(chart).toBeVisible();
  await presentPause(page, ms);
}

function brlToCents(text: string): number {
  const match = text.match(/R\$\s*([\d.]+),(\d{2})/);
  if (!match) return Number.NaN;
  return Number(match[1].replace(/\./g, '')) * 100 + Number(match[2]);
}

async function loginAdmin(page: Page) {
  await page.goto('/login');
  const email = page.getByLabel('E-mail');
  const password = page.getByLabel('Senha');

  // O clique em "Preencher" atualiza o estado do React de forma assíncrona.
  await expect(async () => {
    await page.getByRole('button', { name: 'Usar administrador' }).click();
    await expect(email).toHaveValue(ADMIN.email, { timeout: 1_000 });
    await expect(password).toHaveValue(ADMIN.password, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByTestId('catalog-title')).toBeVisible();
  await presentPause(page, 1200);
}

async function openSalesPage(page: Page) {
  await loginAdmin(page);
  await page.goto('/admin/vendas');
  await expect(page.getByTestId('sales-chart')).toBeVisible();
  await revealChart(page, 1500);
}

async function selectPeriod(page: Page, start: string, end: string) {
  const [startYear, startMonth] = start.split('-');
  const [endYear, endMonth] = end.split('-');
  await page.getByTestId('sales-start-year').selectOption(startYear);
  await page.getByTestId('sales-start-month').selectOption(String(Number(startMonth)));
  await page.getByTestId('sales-end-year').selectOption(endYear);
  await page.getByTestId('sales-end-month').selectOption(String(Number(endMonth)));
}

async function chooseCategories(page: Page, slugs: string[]) {
  for (const slug of CATEGORY_SLUGS) {
    const checkbox = page.getByTestId(`sales-category-${slug}`);
    await expect(checkbox).toBeVisible();
    const checked = await checkbox.isChecked();
    if (slugs.includes(slug) !== checked) {
      await checkbox.click();
    }
  }
}

async function waitForSales(page: Page, bucketCount: number, totalCents: number) {
  await expect(page.getByTestId('sales-buckets')).toHaveText(String(bucketCount), {
    timeout: 20_000,
  });
  await expect
    .poll(async () => brlToCents(await page.getByTestId('sales-total').innerText()), {
      timeout: 20_000,
    })
    .toBe(totalCents);
  await revealChart(page);
}

async function legendCents(page: Page, categoryName: string) {
  const item = page
    .getByTestId('sales-chart-legend')
    .locator('li')
    .filter({ hasText: categoryName });
  await expect(item).toHaveCount(1);
  return brlToCents(await item.locator('strong').innerText());
}

function monthKeys(start: string, end: string) {
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  const cursor = new Date(Date.UTC(startYear, startMonth - 1, 1));
  const last = new Date(Date.UTC(endYear, endMonth - 1, 1));
  const keys: string[] = [];
  while (cursor <= last) {
    keys.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return keys;
}

function monthRange(month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  return {
    gte: new Date(Date.UTC(year, monthNumber - 1, 1)),
    lt: new Date(Date.UTC(year, monthNumber, 1)),
  };
}

async function expectedTotals(start: string, end: string, platformIds: string[]) {
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  const keys = monthKeys(start, end);
  const indexByKey = new Map(keys.map((key, index) => [key, index]));
  const totals = new Map(platformIds.map((id) => [id, Array<number>(keys.length).fill(0)]));

  const orders = await prisma.order.findMany({
    where: {
      status: 'ENTREGUE',
      createdAt: {
        gte: new Date(Date.UTC(startYear, startMonth - 1, 1)),
        lt: new Date(Date.UTC(endYear, endMonth, 1)),
      },
    },
    select: {
      createdAt: true,
      items: { select: { totalCents: true, product: { select: { platformId: true } } } },
    },
  });

  for (const order of orders) {
    const index = indexByKey.get(order.createdAt.toISOString().slice(0, 7));
    if (index === undefined) continue;
    for (const item of order.items) {
      const series = totals.get(item.product.platformId);
      if (series) series[index] += item.totalCents;
    }
  }

  return { keys, totals };
}

async function expectedTotalCents(start: string, end: string) {
  const platforms = await prisma.platform.findMany({ select: { id: true } });
  const { keys, totals } = await expectedTotals(
    start,
    end,
    platforms.map((platform) => platform.id),
  );
  return {
    keys,
    total: [...totals.values()].reduce(
      (sum, series) => sum + series.reduce((seriesTotal, value) => seriesTotal + value, 0),
      0,
    ),
  };
}

async function statusTotals(month: string) {
  const orders = await prisma.order.findMany({
    where: { createdAt: monthRange(month) },
    select: { status: true, items: { select: { totalCents: true } } },
  });
  const delivered = orders.filter((order) => order.status === 'ENTREGUE');
  const sum = (list: typeof orders) =>
    list.reduce(
      (total, order) =>
        total + order.items.reduce((itemTotal, item) => itemTotal + item.totalCents, 0),
      0,
    );
  return {
    deliveredTotal: sum(delivered),
    allTotal: sum(orders),
    deliveredOrders: delivered.length,
  };
}

async function chartPointCounts(page: Page) {
  return page.locator('.sales-chart__frame polyline').evaluateAll((nodes) =>
    nodes.map((node) => (node.getAttribute('points') ?? '').trim().split(/\s+/).length),
  );
}

test('Cenário 1 — uma categoria no período retorna a soma mensal das vendas ENTREGUE', async ({
  page,
}) => {
  const xbox = await prisma.platform.findUniqueOrThrow({ where: { slug: 'xbox' } });
  const start = '2025-11';
  const end = '2026-04';
  const { keys, totals } = await expectedTotals(start, end, [xbox.id]);
  const expected = totals.get(xbox.id)!;
  const expectedTotal = expected.reduce((total, value) => total + value, 0);

  await openSalesPage(page);
  await chooseCategories(page, ['xbox']);
  await selectPeriod(page, start, end);
  await waitForSales(page, keys.length, expectedTotal);

  await expect(page.locator('.sales-chart__frame polyline')).toHaveCount(1);
  expect(await legendCents(page, xbox.name)).toBe(expectedTotal);

  for (let index = 0; index < keys.length; index += 1) {
    const point = page.getByTestId(`sales-point-xbox-${keys[index]}`);
    await point.hover();
    const tooltip = page.getByTestId('sales-tooltip');
    await expect(tooltip).toBeVisible();
    expect(brlToCents((await tooltip.textContent()) ?? '')).toBe(expected[index]);
    await presentPause(page, 800);
  }

  const orders = await prisma.order.count({
    where: {
      status: 'ENTREGUE',
      createdAt: {
        gte: new Date(Date.UTC(2025, 10, 1)),
        lt: new Date(Date.UTC(2026, 4, 1)),
      },
    },
  });
  expect(orders).toBeGreaterThan(0);
});

test('Cenário 2 — duas categorias são comparadas no mesmo período', async ({ page }) => {
  const platforms = await prisma.platform.findMany({
    where: { slug: { in: ['xbox', 'playstation'] } },
  });
  const start = '2026-01';
  const end = '2026-06';
  const { keys, totals } = await expectedTotals(
    start,
    end,
    platforms.map((platform) => platform.id),
  );
  const expectedTotal = [...totals.values()].reduce(
    (sum, series) => sum + series.reduce((seriesTotal, value) => seriesTotal + value, 0),
    0,
  );

  await openSalesPage(page);
  await chooseCategories(page, ['xbox', 'playstation']);
  await selectPeriod(page, start, end);
  await waitForSales(page, keys.length, expectedTotal);

  await expect(page.locator('.sales-chart__frame polyline')).toHaveCount(2);
  expect(await chartPointCounts(page)).toEqual([keys.length, keys.length]);
  await expect(page.getByTestId('sales-chart-legend').locator('li')).toHaveCount(2);

  for (const platform of platforms) {
    const seriesTotal = totals
      .get(platform.id)!
      .reduce((seriesSum, value) => seriesSum + value, 0);
    expect(await legendCents(page, platform.name)).toBe(seriesTotal);
  }
});

test('Cenário 3 — gráfico de linhas em reais agrupado por mês', async ({ page }) => {
  const { keys, total } = await expectedTotalCents('2026-01', '2026-06');

  await openSalesPage(page);
  await selectPeriod(page, '2026-01', '2026-06');
  await waitForSales(page, keys.length, total);

  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'jan/2026' })).toBeVisible();

  const svg = page.locator('[data-testid="sales-chart"] svg');
  await expect(svg).toHaveAttribute('aria-label', /agrupado por mês\/ano/);

  const labels = await page.locator('.sales-chart__axis-label').allTextContents();
  const moneyLabels = labels.filter((label) => /^R\$\s/.test(label));
  expect(moneyLabels.length).toBeGreaterThanOrEqual(2);
  expect(moneyLabels.every((label) => /^R\$\s\d{1,3}(\.\d{3})*,\d{2}$/.test(label))).toBe(true);
  expect(labels).toContain('jan/2026');
  expect(labels).toContain('jun/2026');

  await expect(page.locator('.sales-chart__frame polyline')).toHaveCount(3);
  expect(await chartPointCounts(page)).toEqual([6, 6, 6]);

  const legend = page.getByTestId('sales-chart-legend').locator('li');
  await expect(legend).toHaveCount(3);
  for (const text of await legend.allTextContents()) {
    expect(text).toMatch(/R\$\s/);
  }
});

test('Cenário 4 — alterar o início ou o fim do período gera novo resultado', async ({ page }) => {
  const januaryJune = await expectedTotalCents('2026-01', '2026-06');
  const aprilJune = await expectedTotalCents('2026-04', '2026-06');
  const aprilAugust = await expectedTotalCents('2026-04', '2026-08');

  await openSalesPage(page);
  await selectPeriod(page, '2026-01', '2026-06');
  await waitForSales(page, januaryJune.keys.length, januaryJune.total);
  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'jan/2026' })).toBeVisible();
  const initialTotal = await page.getByTestId('sales-total').innerText();

  await page.getByTestId('sales-start-month').selectOption('4');
  await waitForSales(page, aprilJune.keys.length, aprilJune.total);
  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'abr/2026' })).toBeVisible();
  const afterStartTotal = await page.getByTestId('sales-total').innerText();
  expect(afterStartTotal).not.toBe(initialTotal);
  expect(await chartPointCounts(page)).toEqual([3, 3, 3]);

  await page.getByTestId('sales-end-month').selectOption('8');
  await waitForSales(page, aprilAugust.keys.length, aprilAugust.total);
  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'ago/2026' })).toBeVisible();
  const afterEndTotal = await page.getByTestId('sales-total').innerText();
  expect(afterEndTotal).not.toBe(afterStartTotal);
  expect(await chartPointCounts(page)).toEqual([5, 5, 5]);
});

test('Cenário 5 — compras com status diferente de ENTREGUE não entram no gráfico', async ({
  page,
}) => {
  const month = '2026-09';
  const expected = await statusTotals(month);
  expect(expected.deliveredTotal).toBeLessThan(expected.allTotal);

  await openSalesPage(page);
  await selectPeriod(page, month, month);
  await waitForSales(page, 1, expected.deliveredTotal);

  await expect(page.getByTestId('sales-orders')).toHaveText(String(expected.deliveredOrders));
  expect(brlToCents(await page.getByTestId('sales-total').innerText())).toBe(
    expected.deliveredTotal,
  );
  expect(expected.deliveredTotal).toBeLessThan(expected.allTotal);
});

test('Cenário 6 — compra que passa a ENTREGUE aparece na consulta seguinte', async ({ page }) => {
  const month = '2026-03';
  const candidate = await prisma.order.findFirst({
    where: { status: 'EM_TRANSITO', createdAt: monthRange(month) },
    select: {
      id: true,
      number: true,
      status: true,
      items: { select: { totalCents: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  expect(candidate).not.toBeNull();
  const addedCents = candidate!.items.reduce((total, item) => total + item.totalCents, 0);
  const before = await statusTotals(month);

  await openSalesPage(page);
  await selectPeriod(page, month, month);
  await waitForSales(page, 1, before.deliveredTotal);

  try {
    // A mudança de status é feita pela tela administrativa, como na Etapa 4.
    await page.goto('/admin/pedidos');
    await page.getByTestId('admin-order-search').fill(candidate!.number);
    const row = page.getByTestId('admin-order-row').filter({ hasText: candidate!.number });
    await expect(row).toBeVisible();
    await row.getByTestId('admin-order-open').click();
    await expect(page.getByTestId('admin-order-detail-number')).toHaveText(candidate!.number);
    await page.getByTestId('admin-order-advance').click();
    await expect(page.getByTestId('admin-order-notice')).toContainText(
      'Status do pedido atualizado',
    );
    await presentPause(page, 1500);

    await page.goto('/admin/vendas');
    await expect(page.getByTestId('sales-chart')).toBeVisible();
    await selectPeriod(page, month, month);
    await waitForSales(page, 1, before.deliveredTotal + addedCents);
    await expect(page.getByTestId('sales-orders')).toHaveText(
      String(before.deliveredOrders + 1),
    );
  } finally {
    await prisma.order.update({
      where: { id: candidate!.id },
      data: { status: candidate!.status },
    });
  }
});

test('Cenário 7 — acesso permitido ao administrador e negado aos demais perfis', async ({
  browser,
}) => {
  const adminContext = await browser.newContext({ baseURL: 'http://localhost:5173' });
  const adminPage = await adminContext.newPage();
  await openSalesPage(adminPage);
  await expect(adminPage.getByTestId('sales-chart')).toBeVisible();
  await revealChart(adminPage, 1500);
  await adminContext.close();

  const clientContext = await browser.newContext({ baseURL: 'http://localhost:5173' });
  const clientPage = await clientContext.newPage();
  await login(clientPage);
  await clientPage.goto('/admin/vendas');
  await expect(clientPage.getByRole('heading', { name: 'Acesso restrito' })).toBeVisible();
  await expect(clientPage.getByTestId('sales-chart')).toHaveCount(0);
  await presentPause(clientPage, 1500);
  await clientContext.close();
});

test('Cenário 8 — consulta respondida em até 1 segundo', async ({ page }) => {
  const { keys, total } = await expectedTotalCents('2025-06', '2026-11');

  await openSalesPage(page);
  await page.evaluate(() => {
    const originalFetch = window.fetch.bind(window);
    const state = window as unknown as { __salesFetchTimes: number[] };
    state.__salesFetchTimes = [];
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const startedAt = performance.now();
      const response = await originalFetch(input as RequestInfo, init);
      if (url.includes('/api/admin/sales-history') && response.status === 200) {
        state.__salesFetchTimes.push(performance.now() - startedAt);
      }
      return response;
    };
  });

  await selectPeriod(page, '2025-06', '2026-11');
  await waitForSales(page, keys.length, total);

  await expect
    .poll(
      async () =>
        page.evaluate(
          () =>
            (window as unknown as { __salesFetchTimes?: number[] }).__salesFetchTimes?.length ?? 0,
        ),
      { timeout: 10_000 },
    )
    .toBeGreaterThan(0);

  const measurements = await page.evaluate(
    () => (window as unknown as { __salesFetchTimes: number[] }).__salesFetchTimes,
  );

  await test.info().attach('tempos-de-resposta-ui.json', {
    body: JSON.stringify(measurements, null, 2),
    contentType: 'application/json',
  });

  expect(measurements.length).toBeGreaterThan(0);
  for (const duration of measurements) {
    expect(duration).toBeLessThan(1000);
  }
});
