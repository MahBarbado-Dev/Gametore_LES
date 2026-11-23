/**
 * Captura os prints reais usados no deck Entrega_Final_LES.pptx.
 *
 * O script zera o banco (`npm run db:reset`), percorre a interface como cliente
 * e como admin e grava as oito imagens em `apresentacao/prints/`. Depois basta
 * rodar `python apresentacao/gerar.py`.
 *
 * Pré-requisitos:
 *   - `npm run dev` em execução (web 5173 e api 4000)
 *   - GEMINI_API_KEY configurada em api/.env (a captura do chat depende dela)
 *
 * Uso: node apresentacao/capturar_prints.mjs
 */
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const raiz = join(here, '..');
const prints = join(here, 'prints');
mkdirSync(prints, { recursive: true });

// Estado limpo: sem carrinho pendente, sem feedback e com os pedidos do seed.
execSync('npm run db:reset', { cwd: raiz, stdio: 'inherit' });

const BASE = 'http://localhost:5173';
const IMPL = { width: 1440, height: 980 };
const TEST = { width: 1440, height: 795 };

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: IMPL,
  deviceScaleFactor: 2,
  locale: 'pt-BR',
  reducedMotion: 'reduce',
});
const page = await context.newPage();

async function shot(name, { width = 1440, height = 980, scroll = 0 } = {}) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(250);
  await page.evaluate((y) => window.scrollTo(0, y), scroll);
  await page.waitForTimeout(250);
  const file = join(prints, name);
  await page.screenshot({ path: file, animations: 'disabled' });
  console.log('ok:', name);
}

async function login(email, password) {
  await page.setViewportSize(IMPL);
  await page.goto(`${BASE}/login`);
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
  // O login pode redirecionar para a última rota (ex.: /recommendations após o
  // logout de um cliente); voltar à home garante um estado limpo para o papel.
  await page.waitForTimeout(1200);
  await page.goto(`${BASE}/`);
  await page.getByTestId('catalog-title').waitFor({ state: 'visible', timeout: 20000 });
}

async function logout() {
  await page.getByRole('button', { name: 'Sair' }).click();
  await page.getByTestId('login-submit').waitFor({ state: 'visible', timeout: 15000 });
}

// ---------------------------------------------------------------------------
// Cliente: checkout (Etapa 1) e assistente (Etapa 5)
// ---------------------------------------------------------------------------
await login('cliente@demo.com', 'Senha@123');

await page.getByTestId('product-XB005').getByTestId('add-to-cart').click();
await page.getByTestId('toast').waitFor({ state: 'visible' });
await page.getByTestId('product-XB006').getByTestId('add-to-cart').click();
await page.waitForTimeout(600);

await page.goto(`${BASE}/cart`);
await page.getByTestId('go-checkout').waitFor({ state: 'visible' });
await page.getByTestId('go-checkout').click();

await page.getByRole('heading', { name: 'Finalizar compra' }).waitFor();
await page.getByTestId('address-Casa').check();
await page.getByTestId('coupon-TROCA20A').check();
await page.waitForTimeout(900);
await page.getByTestId('use-card-4242').click();
await page.getByTestId('payment-missing').filter({ hasText: 'Valor completo' }).waitFor({ timeout: 15000 });
await page.waitForTimeout(500);

await shot('e1-implementacao.png', { height: 980, scroll: 0 });

// Assistente: envia uma pergunta real e espera a resposta do Gemini
await page.goto(`${BASE}/recommendations`);
await page.getByTestId('ai-chat-input').waitFor({ timeout: 30000 });
await page.getByTestId('ai-chat-input').fill('Quero um jogo de corrida para jogar com amigos. O que você recomenda?');
await page.getByTestId('ai-send').click();
await page.getByTestId('ai-message-assistant').first().waitFor({ timeout: 90000 });
await page.getByTestId('ai-suggestion').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(900);
await shot('e5-implementacao.png', { height: 980, scroll: 0 });

// Feedback da resposta (evidência da Etapa 5)
await page.getByTestId('ai-feedback-useful').first().click();
await page.getByText(/Avaliação registrada/).waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const box = document.querySelector('[data-testid="ai-messages"]');
  if (box) box.scrollTop = box.scrollHeight;
});
await page.waitForTimeout(500);
await shot('e5-testes.png', { height: 795, scroll: 0 });

await logout();

// ---------------------------------------------------------------------------
// Admin: clientes (Etapa 2), pedidos (Etapa 4) e vendas (Etapa 3)
// ---------------------------------------------------------------------------
await login('admin@demo.com', 'Admin@123');

// Etapa 2 — lista de clientes
await page.goto(`${BASE}/admin/clientes`);
await page.getByTestId('admin-client-row').first().waitFor();
await page.waitForTimeout(600);
await shot('e2-implementacao.png', { width: 1280, height: 872, scroll: 0 });

// Etapa 2 — inativação com motivo (e reativação em seguida)
await page.getByTestId('admin-client-row').filter({ hasText: 'Cliente Demo' })
  .getByTestId('admin-client-open').click();
await page.getByTestId('client-detail-name').waitFor();
await page.getByTestId('client-inactivate').click();
await page.getByTestId('client-inactivate-reason').fill('Solicitou o encerramento da conta por telefone.');
await page.getByTestId('client-inactivate-confirm').click();
await page.getByTestId('client-inactive-alert').waitFor({ timeout: 15000 });
await page.waitForTimeout(500);
await shot('e2-testes.png', { width: 1280, height: 707, scroll: 0 });
await page.getByTestId('client-reactivate').click();
await page.getByText(/Cliente reativado/).waitFor({ timeout: 15000 });

// Etapa 4 — lista de pedidos
await page.goto(`${BASE}/admin/pedidos`);
await page.getByTestId('admin-order-row').first().waitFor();
await page.waitForTimeout(600);
await shot('e4-implementacao.png', { height: 980, scroll: 0 });

// Etapa 4 — pedido com troca solicitada (Ana Paula Souza)
await page.getByTestId('admin-exchanges-tab').click();
await page.getByTestId('admin-exchange-row').first().waitFor();
await page.waitForTimeout(400);
await page.getByTestId('admin-exchange-open').first().click();
await page.getByTestId('admin-order-detail-number').waitFor();
await page.waitForTimeout(500);
await shot('e4-testes.png', { width: 1280, height: 707, scroll: 0 });

// Etapa 3 — análise de vendas
await page.goto(`${BASE}/admin/vendas`);
await page.getByTestId('sales-chart').waitFor({ timeout: 20000 });
await page.waitForTimeout(900);
await shot('e3-implementacao.png', { height: 980, scroll: 0 });

await browser.close();
console.log('capturas concluídas em', prints);
