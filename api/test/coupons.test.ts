import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Coupon, Prisma } from '@prisma/client';
import { planCoupons } from '../src/services/coupons';

type CouponReader = {
  coupon: {
    findMany(args: Prisma.CouponFindManyArgs): Promise<Coupon[]>;
  };
};

function reader(coupons: Coupon[]): CouponReader {
  return {
    coupon: {
      findMany: async (args) => {
        const ids = (args.where?.id as { in?: string[] } | undefined)?.in ?? [];
        return coupons.filter((coupon) => ids.includes(coupon.id));
      },
    },
  };
}

function coupon(
  input: Pick<Coupon, 'id' | 'code' | 'type' | 'valueCents'> & Partial<Coupon>,
): Coupon {
  return {
    status: 'DISPONIVEL',
    ownerId: null,
    expiresAt: null,
    usedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    generatedByOrderId: null,
    ...input,
  };
}

const CLIENT = 'user-cliente';
const OTHER = 'user-outro';

describe('planejamento de cupons', () => {
  it('retorna zeros quando não há cupons', async () => {
    const plan = await planCoupons(reader([]), CLIENT, [], 10000);
    assert.deepEqual(plan, { coupons: [], appliedCents: 0, exchangeCents: 0 });
  });

  it('rejeita cupom inexistente', async () => {
    await assert.rejects(
      () => planCoupons(reader([]), CLIENT, ['nao-existe'], 10000),
      /não foram encontrados/,
    );
  });

  it('rejeita cupom já utilizado', async () => {
    const used = coupon({
      id: 'c1',
      code: 'PROMO10',
      type: 'PROMOCIONAL',
      valueCents: 1000,
      status: 'USADO',
    });
    await assert.rejects(() => planCoupons(reader([used]), CLIENT, ['c1'], 10000), /já foi utilizado/);
  });

  it('rejeita cupom expirado', async () => {
    const expired = coupon({
      id: 'c1',
      code: 'PROMO10',
      type: 'PROMOCIONAL',
      valueCents: 1000,
      expiresAt: new Date('2020-01-01T00:00:00Z'),
    });
    await assert.rejects(() => planCoupons(reader([expired]), CLIENT, ['c1'], 10000), /expirado/);
  });

  it('rejeita cupom de troca de outro cliente', async () => {
    const otherCoupon = coupon({
      id: 'c1',
      code: 'TROCA40',
      type: 'TROCA',
      valueCents: 4000,
      ownerId: OTHER,
    });
    await assert.rejects(
      () => planCoupons(reader([otherCoupon]), CLIENT, ['c1'], 10000),
      /não pertence a este cliente/,
    );
  });

  it('rejeita cupom promocional nominal de outro cliente', async () => {
    const otherCoupon = coupon({
      id: 'c1',
      code: 'PROMO10',
      type: 'PROMOCIONAL',
      valueCents: 1000,
      ownerId: OTHER,
    });
    await assert.rejects(
      () => planCoupons(reader([otherCoupon]), CLIENT, ['c1'], 10000),
      /não pertence a este cliente/,
    );
  });

  it('permite apenas um cupom promocional por compra (RN0033)', async () => {
    const first = coupon({ id: 'c1', code: 'PROMO10', type: 'PROMOCIONAL', valueCents: 1000 });
    const second = coupon({ id: 'c2', code: 'PROMO15', type: 'PROMOCIONAL', valueCents: 1500 });
    await assert.rejects(
      () => planCoupons(reader([first, second]), CLIENT, ['c1', 'c2'], 10000),
      /Apenas um cupom promocional/,
    );
  });

  it('aplica os cupons e calcula o excedente de troca (RN0036)', async () => {
    const first = coupon({ id: 'c1', code: 'TROCA40', type: 'TROCA', valueCents: 4000, ownerId: CLIENT });
    const second = coupon({ id: 'c2', code: 'TROCA20', type: 'TROCA', valueCents: 2000, ownerId: CLIENT });

    const plan = await planCoupons(reader([first, second]), CLIENT, ['c1', 'c2'], 4730);

    assert.equal(plan.appliedCents, 4730);
    assert.equal(plan.exchangeCents, 1270);
    assert.equal(plan.coupons.length, 2);
  });

  it('rejeita cupom que ultrapassa o valor do pedido (RN0036)', async () => {
    const first = coupon({ id: 'c1', code: 'TROCA40', type: 'TROCA', valueCents: 4000, ownerId: CLIENT });
    const second = coupon({ id: 'c2', code: 'TROCA20', type: 'TROCA', valueCents: 2000, ownerId: CLIENT });
    const third = coupon({ id: 'c3', code: 'TROCA35', type: 'TROCA', valueCents: 3500, ownerId: CLIENT });

    await assert.rejects(
      () => planCoupons(reader([first, second, third]), CLIENT, ['c1', 'c2', 'c3'], 4730),
      /desnecessário/,
    );
  });

  it('ignora ids duplicados antes de buscar os cupons', async () => {
    const promo = coupon({ id: 'c1', code: 'PROMO10', type: 'PROMOCIONAL', valueCents: 1000 });
    const plan = await planCoupons(reader([promo]), CLIENT, ['c1', 'c1'], 10000);
    assert.equal(plan.coupons.length, 1);
    assert.equal(plan.appliedCents, 1000);
  });
});
