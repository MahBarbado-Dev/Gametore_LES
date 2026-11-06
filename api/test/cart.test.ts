import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CART_TTL_MINUTES, cartExpiryFrom } from '../src/services/cart';

describe('expiração do carrinho', () => {
  it('define a reserva em 20 minutos', () => {
    assert.equal(CART_TTL_MINUTES, 20);
  });

  it('calcula a expiração a partir do instante informado', () => {
    const now = new Date('2026-11-06T12:00:00Z');
    assert.equal(cartExpiryFrom(now).toISOString(), '2026-11-06T12:20:00.000Z');
  });

  it('não altera o instante original', () => {
    const now = new Date('2026-11-06T12:00:00Z');
    cartExpiryFrom(now);
    assert.equal(now.toISOString(), '2026-11-06T12:00:00.000Z');
  });
});
