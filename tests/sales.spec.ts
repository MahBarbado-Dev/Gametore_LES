import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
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

type SalesSeries = {
  categoryId: string;
  name: string;
  slug: string;
  totalsCents: number[];
};

type SalesHistory = {
  start: string;
  end: string;
  buckets: { key: string; label: string; longLabel: string }[];
  availableCategories: { id: string; name: string; slug: string }[];
  series: SalesSeries[];
  totalCents: number;
  orderCount: number;
  durationMs: number;
};

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function loginApi(
  request: APIRequestContext,
  credentials: { email: string; password: string },
) {
  const response = await request.post('/api/auth/login', { data: credentials });
  expect(response.status()).toBe(200);
}

async function fetchSales(request: APIRequestContext, params: Record<string, string>) {
  const response = await request.get('/api/admin/sales-history', { params });
  expect(response.status()).toBe(200);
  return (await response.json()) as SalesHistory;
}

async function loginAdmin(page: Page) {
  await page.goto('/login');
  const email = page.getByLabel('E-mail');
  const password = page.getByLabel('Senha');

  // Aguarda o estado do React refletir as credenciais antes de enviar.
  await expect(async () => {
    await page.getByRole('button', { name: 'Usar administrador' }).click();
    await expect(email).toHaveValue(ADMIN.email, { timeout: 1_000 });
    await expect(password).toHaveValue(ADMIN.password, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByTestId('catalog-title')).toBeVisible();
}

async function openSalesPage(page: Page) {
  await loginAdmin(page);
  await page.goto('/admin/vendas');
  await expect(page.getByTestId('sales-chart')).toBeVisible();
}

async function selectPeriod(page: Page, start: string, end: string) {
  const [startYear, startMonth] = start.split('-');
  const [endYear, endMonth] = end.split('-');
  await page.getByTestId('sales-start-year').selectOption(startYear);
  await page.getByTestId('sales-start-month').selectOption(String(Number(startMonth)));
  await page.getByTestId('sales-end-year').selectOption(endYear);
  await page.getByTestId('sales-end-month').selectOption(String(Number(endMonth)));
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
  request,
}) => {
  await loginApi(request, ADMIN);
  const xbox = await prisma.platform.findUniqueOrThrow({ where: { slug: 'xbox' } });
  const start = '2025-11';
  const end = '2026-04';
  const { keys, totals } = await expectedTotals(start, end, [xbox.id]);
  const expected = totals.get(xbox.id)!;

  const data = await fetchSales(request, { start, end, categories: xbox.id });

  expect(data.buckets.map((bucket) => bucket.key)).toEqual(keys);
  expect(data.series).toHaveLength(1);
  expect(data.series[0].categoryId).toBe(xbox.id);
  expect(data.series[0].totalsCents).toEqual(expected);
  expect(data.totalCents).toBe(expected.reduce((total, value) => total + value, 0));
  expect(data.orderCount).toBeGreaterThan(0);
});

test('Cenário 2 — duas categorias são comparadas no mesmo período', async ({ request }) => {
  await loginApi(request, ADMIN);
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

  const data = await fetchSales(request, {
    start,
    end,
    categories: platforms.map((platform) => platform.id).join(','),
  });

  expect(data.buckets.map((bucket) => bucket.key)).toEqual(keys);
  expect(data.series).toHaveLength(2);
  const seriesById = new Map(data.series.map((series) => [series.categoryId, series]));
  for (const platform of platforms) {
    const expectedSeries = totals.get(platform.id)!;
    expect(seriesById.get(platform.id)?.totalsCents).toEqual(expectedSeries);
  }
  expect(data.totalCents).toBe(
    data.series.reduce(
      (total, series) =>
        total + series.totalsCents.reduce((seriesTotal, value) => seriesTotal + value, 0),
      0,
    ),
  );
});

test('Cenário 3 — gráfico de linhas em reais agrupado por mês', async ({ page }) => {
  await openSalesPage(page);
  await selectPeriod(page, '2026-01', '2026-06');
  await expect(page.getByTestId('sales-buckets')).toHaveText('6');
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
  await openSalesPage(page);
  await selectPeriod(page, '2026-01', '2026-06');
  await expect(page.getByTestId('sales-buckets')).toHaveText('6');
  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'jan/2026' })).toBeVisible();
  const initialTotal = await page.getByTestId('sales-total').innerText();

  await page.getByTestId('sales-start-month').selectOption('4');
  await expect(page.getByTestId('sales-buckets')).toHaveText('3');
  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'abr/2026' })).toBeVisible();
  const afterStartTotal = await page.getByTestId('sales-total').innerText();
  expect(afterStartTotal).not.toBe(initialTotal);
  expect(await chartPointCounts(page)).toEqual([3, 3, 3]);

  await page.getByTestId('sales-end-month').selectOption('8');
  await expect(page.getByTestId('sales-buckets')).toHaveText('5');
  await expect(page.locator('.sales-chart__axis-label').filter({ hasText: 'ago/2026' })).toBeVisible();
  const afterEndTotal = await page.getByTestId('sales-total').innerText();
  expect(afterEndTotal).not.toBe(afterStartTotal);
  expect(await chartPointCounts(page)).toEqual([5, 5, 5]);
});

test('Cenário 5 — compras com status diferente de ENTREGUE não entram no gráfico', async ({
  request,
}) => {
  await loginApi(request, ADMIN);
  const month = '2026-09';
  const expected = await statusTotals(month);
  expect(expected.deliveredTotal).toBeLessThan(expected.allTotal);

  const data = await fetchSales(request, { start: month, end: month });

  expect(data.totalCents).toBe(expected.deliveredTotal);
  expect(data.totalCents).toBeLessThan(expected.allTotal);
  expect(data.orderCount).toBe(expected.deliveredOrders);
});

test('Cenário 6 — compra que passa a ENTREGUE aparece na consulta seguinte', async ({
  request,
}) => {
  await loginApi(request, ADMIN);
  const month = '2026-03';
  const candidate = await prisma.order.findFirst({
    where: { status: { not: 'ENTREGUE' }, createdAt: monthRange(month) },
    select: {
      id: true,
      status: true,
      items: { select: { totalCents: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  expect(candidate).not.toBeNull();
  const addedCents = candidate!.items.reduce((total, item) => total + item.totalCents, 0);

  const before = await fetchSales(request, { start: month, end: month });
  try {
    await prisma.order.update({
      where: { id: candidate!.id },
      data: { status: 'ENTREGUE' },
    });

    const after = await fetchSales(request, { start: month, end: month });

    expect(after.totalCents).toBe(before.totalCents + addedCents);
    expect(after.orderCount).toBe(before.orderCount + 1);
  } finally {
    await prisma.order.update({
      where: { id: candidate!.id },
      data: { status: candidate!.status },
    });
  }
});

test('Cenário 7 — acesso permitido ao administrador e negado aos demais perfis', async ({
  browser,
  request,
}) => {
  await loginApi(request, ADMIN);
  const adminResponse = await request.get('/api/admin/sales-history', {
    params: { start: '2026-01', end: '2026-06' },
  });
  expect(adminResponse.status()).toBe(200);

  await loginApi(request, CLIENT);
  const clientResponse = await request.get('/api/admin/sales-history', {
    params: { start: '2026-01', end: '2026-06' },
  });
  expect(clientResponse.status()).toBe(403);
  expect((await clientResponse.json()).error).toContain('administrador');

  const adminContext = await browser.newContext({ baseURL: 'http://localhost:5173' });
  const adminPage = await adminContext.newPage();
  await openSalesPage(adminPage);
  await expect(adminPage.getByTestId('sales-chart')).toBeVisible();
  await adminContext.close();

  const clientContext = await browser.newContext({ baseURL: 'http://localhost:5173' });
  const clientPage = await clientContext.newPage();
  await login(clientPage);
  await clientPage.goto('/admin/vendas');
  await expect(clientPage.getByRole('heading', { name: 'Acesso restrito' })).toBeVisible();
  await expect(clientPage.getByTestId('sales-chart')).toHaveCount(0);
  await clientContext.close();
});

test('Cenário 8 — consulta respondida em até 1 segundo', async ({ request }) => {
  await loginApi(request, ADMIN);
  const measurements: { durationMs: number; elapsedMs: number }[] = [];

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const startedAt = Date.now();
    const response = await request.get('/api/admin/sales-history', {
      params: { start: '2025-06', end: '2026-10' },
    });
    const elapsedMs = Date.now() - startedAt;
    expect(response.status()).toBe(200);
    const data = (await response.json()) as SalesHistory;
    measurements.push({ durationMs: data.durationMs, elapsedMs });
  }

  await test.info().attach('tempos-de-resposta.json', {
    body: JSON.stringify(measurements, null, 2),
    contentType: 'application/json',
  });

  for (const measurement of measurements) {
    expect(measurement.durationMs).toBeLessThanOrEqual(1000);
    expect(measurement.elapsedMs).toBeLessThan(1000);
  }
});
