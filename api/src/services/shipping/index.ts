import { ShippingStrategyFactory } from './ShippingStrategyFactory';

export { ShippingStrategyFactory } from './ShippingStrategyFactory';
export { PER_ITEM_CENTS } from './ShippingStrategy';
export type { ShippingStrategy } from './ShippingStrategy';

export function isValidState(state: string): boolean {
  return ShippingStrategyFactory.isValidState(state);
}

export function shippingCentsFor(state: string, itemCount: number): number {
  return ShippingStrategyFactory.forState(state).calculate(itemCount);
}
