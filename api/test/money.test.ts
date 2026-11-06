import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatBRL } from '../src/services/money';

function normalize(value: string) {
  return value.replace(/\u00a0/g, ' ');
}

describe('formatação monetária', () => {
  it('formata centavos em reais', () => {
    assert.equal(normalize(formatBRL(1234)), 'R$ 12,34');
  });

  it('formata valores inteiros com duas casas', () => {
    assert.equal(normalize(formatBRL(100000)), 'R$ 1.000,00');
  });

  it('formata zero', () => {
    assert.equal(normalize(formatBRL(0)), 'R$ 0,00');
  });
});
