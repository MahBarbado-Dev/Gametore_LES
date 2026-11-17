import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import path from 'node:path';

const WEB = 'http://localhost:5173';
const CLIENT = { email: 'cliente@demo.com', password: 'Senha@123' };
const ADMIN = { email: 'admin@demo.com', password: 'Admin@123' };

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: `file:${path.resolve(process.cwd(), 'api/prisma/dev.db').split(path.sep).join('/')}`,
    },
  },
});

test.describe.configure({ mode: 'serial' });

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function newSession(browser: Browser) {
  const context = await browser.newContext({ baseURL: WEB });
  return { context, api: context.request };
}

async function loginAs(api: APIRequestContext, credentials: { email: string; password: string }) {
  const response = await api.post('/api/auth/login', { data: credentials });
  expect(response.status()).toBe(200);
  return response;
}

async function clearCart(api: APIRequestContext) {
  const response = await api.get('/api/cart');
  if (response.status() !== 200) return;
  const payload = (await response.json()) as { cart: { items: { productId: string }[] } };
  for (const item of payload.cart.items) {
    await api.delete(`/api/cart/items/${item.productId}`);
  }
}

test('CT-01 — login, logout e autorização por perfil', async ({ browser }) => {
  const client = await newSession(browser);
  try {
    const invalid = await client.api.post('/api/auth/login', {
      data: { email: CLIENT.email, password: 'senha-incorreta' },
    });
    expect(invalid.status()).toBe(401);
    expect((await invalid.json()).error).toContain('inválidos');

    await loginAs(client.api, CLIENT);

    const me = await client.api.get('/api/auth/me');
    expect(me.status()).toBe(200);
    expect((await me.json()).user.role).toBe('CLIENT');

    const forbidden = await client.api.get('/api/admin/orders');
    expect(forbidden.status()).toBe(403);

    const logout = await client.api.post('/api/auth/logout');
    expect(logout.status()).toBe(204);

    const afterLogout = await client.api.get('/api/auth/me');
    expect(afterLogout.status()).toBe(401);
  } finally {
    await client.context.close();
  }

  const admin = await newSession(browser);
  try {
    await loginAs(admin.api, ADMIN);
    const allowed = await admin.api.get('/api/admin/orders', {
      params: { page: '1', pageSize: '1' },
    });
    expect(allowed.status()).toBe(200);
    expect((await allowed.json()).orders).toHaveLength(1);
  } finally {
    await admin.context.close();
  }
});

test('CT-02 — carrinho respeita estoque e remove itens', async ({ browser }) => {
  const client = await newSession(browser);
  try {
    await loginAs(client.api, CLIENT);
    await clearCart(client.api);

    const catalog = await client.api.get('/api/catalog/products');
    expect(catalog.status()).toBe(200);
    const products = ((await catalog.json()) as {
      products: { id: string; code: string; stock: number }[];
    }).products;
    const product = products.find((item) => item.code === 'XB008');
    expect(product, 'produto XB008 deve existir no seed').toBeTruthy();
    const stock = product!.stock;
    expect(stock).toBeGreaterThanOrEqual(2);

    const added = await client.api.post('/api/cart/items', {
      data: { productId: product!.id, quantity: 2 },
    });
    expect(added.status()).toBe(201);
    let cart = (await added.json()).cart as {
      items: { productId: string; quantity: number }[];
    };
    expect(cart.items.find((item) => item.productId === product!.id)?.quantity).toBe(2);

    const atLimit = await client.api.patch(`/api/cart/items/${product!.id}`, {
      data: { quantity: stock },
    });
    expect(atLimit.status()).toBe(200);

    const aboveLimit = await client.api.patch(`/api/cart/items/${product!.id}`, {
      data: { quantity: stock + 1 },
    });
    expect(aboveLimit.status()).toBe(409);
    expect((await aboveLimit.json()).error).toContain('acima do estoque');

    const removed = await client.api.delete(`/api/cart/items/${product!.id}`);
    expect(removed.status()).toBe(200);
    cart = (await removed.json()).cart as { items: { productId: string }[] };
    expect(cart.items.find((item) => item.productId === product!.id)).toBeUndefined();

    const addAboveStock = await client.api.post('/api/cart/items', {
      data: { productId: product!.id, quantity: stock + 1 },
    });
    expect(addAboveStock.status()).toBe(409);
  } finally {
    await clearCart(client.api).catch(() => undefined);
    await client.context.close();
  }
});

test('CT-05 — transições de status são validadas pela API administrativa', async ({ browser }) => {
  const original = await prisma.order.findFirst({
    where: { status: 'EM_ABERTO' },
    select: { id: true, status: true, number: true },
  });
  expect(original, 'o seed deve conter ao menos um pedido EM_ABERTO').not.toBeNull();

  const admin = await newSession(browser);
  try {
    await loginAs(admin.api, ADMIN);

    const invalid = await admin.api.patch(`/api/admin/orders/${original!.id}/status`, {
      data: { status: 'ENTREGUE' },
    });
    expect(invalid.status()).toBe(409);
    expect((await invalid.json()).error).toContain('Transição inválida');

    const valid = await admin.api.patch(`/api/admin/orders/${original!.id}/status`, {
      data: { status: 'PAGAMENTO_REALIZADO' },
    });
    expect(valid.status()).toBe(200);
    expect((await valid.json()).order.status).toBe('PAGAMENTO_REALIZADO');

    const backwards = await admin.api.patch(`/api/admin/orders/${original!.id}/status`, {
      data: { status: 'EM_ABERTO' },
    });
    expect(backwards.status()).toBe(400);
  } finally {
    await prisma.order.update({
      where: { id: original!.id },
      data: { status: original!.status },
    });
    await admin.context.close();
  }
});
