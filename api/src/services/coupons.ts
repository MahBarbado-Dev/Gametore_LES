import type { Coupon, Prisma } from '@prisma/client';
import { ApiError } from '../errors';

type CouponReader = {
  coupon: {
    findMany(args: Prisma.CouponFindManyArgs): Promise<Coupon[]>;
  };
};

export interface CouponPlan {
  coupons: Coupon[];
  lines: { coupon: Coupon; valueCents: number }[];
  appliedCents: number;
  exchangeCents: number;
}

/** Valor efetivo do cupom: fixo em centavos ou percentual sobre o total da compra. */
export function couponValueCents(coupon: Coupon, totalCents: number): number {
  if (coupon.valueType === 'PORCENTAGEM') {
    const percent = coupon.percent ?? 0;
    return Math.floor((totalCents * percent) / 100);
  }
  return coupon.valueCents;
}

export async function planCoupons(
  db: CouponReader,
  userId: string,
  couponIds: string[],
  totalCents: number,
): Promise<CouponPlan> {
  const uniqueIds = [...new Set(couponIds)];
  if (uniqueIds.length === 0) {
    return { coupons: [], lines: [], appliedCents: 0, exchangeCents: 0 };
  }

  const coupons = await db.coupon.findMany({ where: { id: { in: uniqueIds } } });
  if (coupons.length !== uniqueIds.length) {
    throw new ApiError(400, 'Um ou mais cupons não foram encontrados.');
  }

  for (const coupon of coupons) {
    if (coupon.status !== 'DISPONIVEL') {
      throw new ApiError(400, `O cupom ${coupon.code} já foi utilizado.`);
    }
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
      throw new ApiError(400, `O cupom ${coupon.code} está expirado.`);
    }
    if (coupon.type === 'TROCA' && coupon.ownerId !== userId) {
      throw new ApiError(400, `O cupom ${coupon.code} não pertence a este cliente.`);
    }
    if (coupon.type === 'PROMOCIONAL' && coupon.ownerId && coupon.ownerId !== userId) {
      throw new ApiError(400, `O cupom ${coupon.code} não pertence a este cliente.`);
    }
    if (coupon.type !== 'TROCA' && coupon.type !== 'PROMOCIONAL') {
      throw new ApiError(400, `Tipo de cupom inválido: ${coupon.type}.`);
    }
  }

  const promotional = coupons.filter((c) => c.type === 'PROMOCIONAL');
  if (promotional.length > 1) {
    throw new ApiError(400, 'Apenas um cupom promocional pode ser utilizado por compra (RN0033).');
  }

  // RN0035/RN0036: usa o valor máximo dos cupons. Ordenados do maior para o
  // menor, paramos assim que o total da compra é coberto; qualquer cupom além
  // disso seria desnecessário (é exatamente o caso dos 3 cupons do DRS).
  let sumCents = 0;
  let covered = false;
  const lines: { coupon: Coupon; valueCents: number }[] = [];
  const ordered = [...coupons]
    .map((coupon) => ({ coupon, valueCents: couponValueCents(coupon, totalCents) }))
    .sort((a, b) => b.valueCents - a.valueCents);

  for (const line of ordered) {
    if (covered) {
      throw new ApiError(
        400,
        `O cupom ${line.coupon.code} é desnecessário nesta compra (RN0036). Remova os cupons que excedem o valor do pedido.`,
      );
    }
    lines.push(line);
    sumCents += line.valueCents;
    if (sumCents >= totalCents) covered = true;
  }

  const appliedCents = Math.min(sumCents, totalCents);
  return {
    coupons,
    lines,
    appliedCents,
    exchangeCents: sumCents - appliedCents,
  };
}
