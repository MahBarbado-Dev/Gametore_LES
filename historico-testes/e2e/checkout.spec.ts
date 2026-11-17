import { expect, test } from '@playwright/test';
import {
  addToCart,
  expectStatusOpen,
  finalizeOrder,
  login,
  openCheckout,
  selectSavedAddress,
  useSavedCard,
} from './helpers';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await login(page);
});

test('Cenário 1 — múltiplos itens e ajuste de quantidade', async ({ page }) => {
  await addToCart(page, 'XB002', 2);
  await addToCart(page, 'XB003');

  await page.goto('/cart');
  const halo = page.getByTestId('cart-item').filter({ hasText: 'Halo Infinite' });
  await halo.getByTestId('cart-qty-plus').click();
  await expect(halo.getByTestId('cart-qty')).toHaveText('2');
  await expect(page.getByTestId('cart-subtotal')).toHaveText('R$ 699,60');
  await expect(page.getByTestId('cart-item')).toHaveCount(2);

  await page.getByTestId('go-checkout').click();
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 719,50');
  await selectSavedAddress(page, 'Casa');
  await useSavedCard(page, '4242');
  await expect(page.getByTestId('card-amount')).toHaveValue('719,50');

  const number = await finalizeOrder(page);
  expect(number).toMatch(/^PED-\d{4}-\d{4}$/);
  await expectStatusOpen(page);

  const items = page.locator('.order-item');
  await expect(items).toHaveCount(2);
  await expect(items.filter({ hasText: 'Gears 5' })).toContainText('2×');
  await expect(items.filter({ hasText: 'Halo Infinite' })).toContainText('2×');
  await expect(page.getByTestId('order-total')).toHaveText('R$ 719,50');
});

test('Cenário 2 — compra com endereço e cartão salvos', async ({ page }) => {
  await addToCart(page, 'XB005');
  await openCheckout(page);

  await selectSavedAddress(page, 'Trabalho');
  await expect(page.getByTestId('checkout-shipping')).toHaveText('R$ 12,40');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 112,30');

  await useSavedCard(page, '4444');
  await expect(page.getByTestId('card-amount')).toHaveValue('112,30');

  await finalizeOrder(page);
  await expectStatusOpen(page);
  await expect(page.getByTestId('order-total')).toHaveText('R$ 112,30');

  const payment = page.locator('.payment-block').filter({ hasText: 'Cartões' });
  await expect(payment).toContainText('Mastercard •••• 4444');
  await expect(payment).toContainText('R$ 112,30');
  await expect(page.locator('.panel').filter({ hasText: 'Entrega' })).toContainText('Avenida Paulista, 1000');
});

test('Cenário 3 — novo endereço e novo cartão incorporados ao perfil', async ({ page }) => {
  await addToCart(page, 'NS008');
  await openCheckout(page);

  await page.getByTestId('address-new').check();
  await page.getByTestId('address-street').fill('Rua das Gaivotas');
  await page.getByTestId('address-number').fill('45');
  await page.getByTestId('address-neighborhood').fill('Centro');
  await page.getByTestId('address-zip').fill('28970-000');
  await page.getByTestId('address-city').fill('Cabo Frio');
  await page.getByTestId('address-state').selectOption('RJ');
  await page.getByTestId('address-country').fill('Brasil');
  await page.getByTestId('address-notes').fill('Próximo à praia');
  await page.getByTestId('save-address').check();
  await page.getByTestId('address-label').fill('Praia');

  await expect(page.getByTestId('checkout-shipping')).toHaveText('R$ 12,40');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 47,30');

  await page.getByTestId('new-card-number').fill('4111 1111 1111 1111');
  await page.getByTestId('new-card-name').fill('MARIA TESTE');
  await page.getByTestId('new-card-brand').selectOption({ label: 'Visa' });
  await page.getByTestId('new-card-cvv').fill('123');
  await page.getByTestId('save-card').check();
  await page.getByTestId('add-new-card').click();
  await expect(page.getByTestId('card-amount')).toHaveValue('47,30');

  await finalizeOrder(page);
  await expectStatusOpen(page);
  await expect(page.getByTestId('order-total')).toHaveText('R$ 47,30');
  await expect(page.locator('.panel').filter({ hasText: 'Entrega' })).toContainText('Rua das Gaivotas, 45');
  await expect(page.locator('.panel').filter({ hasText: 'Entrega' })).toContainText('Cabo Frio/RJ');

  await page.goto('/profile');
  await expect(page.getByTestId('profile-address').filter({ hasText: 'Praia' })).toContainText(
    'Rua das Gaivotas, 45',
  );
  await expect(page.getByTestId('profile-card').filter({ hasText: '1111' })).toContainText('Visa');
});

test('Cenário 4 — pagamento com múltiplos cartões (mínimo de R$ 10,00)', async ({ page }) => {
  await addToCart(page, 'XB004');
  await addToCart(page, 'XB008');
  await openCheckout(page);

  await selectSavedAddress(page, 'Casa');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 354,70');

  await useSavedCard(page, '4242');
  await useSavedCard(page, '4444');
  const amounts = page.getByTestId('card-amount');
  await expect(amounts).toHaveCount(2);
  await amounts.nth(0).fill('5,00');
  await amounts.nth(1).fill('349,70');

  await page.getByTestId('finalize-order').click();
  await expect(page.getByTestId('checkout-error')).toContainText('no mínimo R$ 10,00');

  await amounts.nth(0).fill('100,00');
  await amounts.nth(1).fill('254,70');
  await finalizeOrder(page);
  await expectStatusOpen(page);
  await expect(page.getByTestId('order-total')).toHaveText('R$ 354,70');

  const payment = page.locator('.payment-block').filter({ hasText: 'Cartões' });
  await expect(payment).toContainText('Visa •••• 4242');
  await expect(payment).toContainText('R$ 100,00');
  await expect(payment).toContainText('Mastercard •••• 4444');
  await expect(payment).toContainText('R$ 254,70');
});

test('Cenário 5 — cupons com cartão abaixo de R$ 10,00 (RN0035)', async ({ page }) => {
  await addToCart(page, 'NS008');
  await openCheckout(page);
  await selectSavedAddress(page, 'Casa');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 47,30');

  await page.getByTestId('coupon-PROMO10').check();
  await expect(page.getByTestId('checkout-coupons')).toHaveText('− R$ 10,00');
  await page.getByTestId('coupon-PROMO15').click();
  await expect(page.getByTestId('checkout-error')).toContainText('Apenas um cupom promocional');
  await expect(page.getByTestId('coupon-PROMO15')).not.toBeChecked();
  await page.getByTestId('coupon-PROMO10').uncheck();
  await expect(page.getByTestId('checkout-coupons')).toHaveText('—');

  await page.getByTestId('coupon-TROCA40A').check();
  await expect(page.getByTestId('checkout-coupons')).toHaveText('− R$ 40,00');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 7,30');

  await useSavedCard(page, '4242');
  await expect(page.getByTestId('card-amount')).toHaveValue('7,30');
  await finalizeOrder(page);
  await expectStatusOpen(page);
  await expect(page.getByTestId('order-total')).toHaveText('R$ 7,30');

  const payment = page.locator('.payment-block').filter({ hasText: 'Cartões' });
  await expect(payment).toContainText('Visa •••• 4242');
  await expect(payment).toContainText('R$ 7,30');
  const coupons = page.locator('.payment-block').filter({ hasText: 'Cupons utilizados' });
  await expect(coupons).toContainText('TROCA40A');
});

test('Cenário 6 — cupons excedentes geram cupom de troca (RN0036)', async ({ page }) => {
  await addToCart(page, 'NS008');
  await openCheckout(page);
  await selectSavedAddress(page, 'Casa');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 47,30');

  await page.getByTestId('coupon-TROCA40B').check();
  await page.getByTestId('coupon-TROCA20B').check();
  await expect(page.getByTestId('checkout-coupons')).toHaveText('− R$ 47,30');
  await expect(page.getByTestId('checkout-exchange')).toHaveText('R$ 12,70');
  await expect(page.getByTestId('checkout-remaining')).toHaveText('R$ 0,00');

  await page.getByTestId('coupon-TROCA35B').check();
  await expect(page.getByTestId('coupon-issue')).toContainText('desnecessário');
  await expect(page.getByTestId('finalize-order')).toBeDisabled();
  await page.getByTestId('coupon-TROCA35B').uncheck();
  await expect(page.getByTestId('coupon-issue')).toBeHidden();
  await expect(page.getByTestId('finalize-order')).toBeEnabled();

  await finalizeOrder(page);
  await expectStatusOpen(page);
  await expect(page.getByTestId('order-total')).toHaveText('R$ 0,00');
  await expect(page.locator('.payment-block').filter({ hasText: 'Cartões' })).toContainText(
    'Compra paga integralmente com cupons.',
  );

  const exchangeAlert = page.getByTestId('exchange-coupon');
  await expect(exchangeAlert).toContainText('R$ 12,70');
  const alertText = await exchangeAlert.innerText();
  const code = alertText.match(/TROCA-PED-\d{4}-\d{4}/)?.[0];
  expect(code).toBeTruthy();

  await page.goto('/profile');
  await expect(page.getByTestId('profile-coupon').filter({ hasText: code! })).toContainText('R$ 12,70');
});

test('Cenário 7 — pedidos registrados com status EM ABERTO', async ({ page }) => {
  await page.goto('/orders');
  const rows = page.getByTestId('order-row');
  await expect(rows).toHaveCount(6);
  for (let i = 0; i < 6; i += 1) {
    await expect(rows.nth(i).getByTestId('order-status')).toHaveText('EM ABERTO');
  }

  await rows.first().click();
  await expectStatusOpen(page);
  await expect(page.getByTestId('order-number')).toHaveText(/^PED-\d{4}-\d{4}$/);
});
