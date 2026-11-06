import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PER_ITEM_CENTS, isValidState, shippingCentsFor } from '../src/services/shipping';
import { ShippingStrategyFactory } from '../src/services/shipping/ShippingStrategyFactory';

const BASE_BY_STATE: Record<string, number> = {
  SP: 990, RJ: 990, MG: 990, ES: 990,
  PR: 1290, SC: 1290, RS: 1290,
  DF: 1590, GO: 1590, MT: 1590, MS: 1590,
  BA: 1890, SE: 1890, AL: 1890, PE: 1890, PB: 1890, RN: 1890, CE: 1890, PI: 1890, MA: 1890,
  AM: 2290, PA: 2290, AC: 2290, AP: 2290, RO: 2290, RR: 2290, TO: 2290,
};

describe('Strategy de frete por região', () => {
  for (const [state, base] of Object.entries(BASE_BY_STATE)) {
    it(`mantém o valor de ${state}`, () => {
      assert.equal(shippingCentsFor(state, 0), base);
      assert.equal(shippingCentsFor(state, 3), base + PER_ITEM_CENTS * 3);
    });
  }

  it('normaliza UF em minúsculas e com espaços', () => {
    assert.equal(shippingCentsFor(' sp ', 2), 990 + 500);
  });

  it('rejeita UF inexistente', () => {
    assert.equal(isValidState('XX'), false);
    assert.throws(() => shippingCentsFor('XX', 1), /UF inválida/);
  });
});

describe('ShippingStrategyFactory', () => {
  it('devolve a mesma estratégia para UFs da mesma região', () => {
    const sp = ShippingStrategyFactory.forState('SP');
    const rj = ShippingStrategyFactory.forState('RJ');
    assert.equal(sp, rj);
    assert.equal(sp.regionName, 'Sudeste');
  });

  it('separa regiões diferentes', () => {
    const strategy = ShippingStrategyFactory.forState('AM');
    assert.equal(strategy.regionName, 'Norte');
    assert.equal(strategy.baseCents, 2290);
  });
});
