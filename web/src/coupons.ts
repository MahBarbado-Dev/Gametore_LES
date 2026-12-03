import { formatBRL } from './api';

/** Rótulo do valor do cupom: fixo em reais ou percentual de desconto. */
export function couponValueLabel(coupon: {
  valueType?: string | null;
  percent?: number | null;
  valueCents: number;
}): string {
  if (coupon.valueType === 'PORCENTAGEM' && coupon.percent) {
    return `${coupon.percent}% de desconto`;
  }
  return formatBRL(coupon.valueCents);
}
