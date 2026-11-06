import {
  CenterWestShippingStrategy,
  NorthShippingStrategy,
  NortheastShippingStrategy,
  SouthShippingStrategy,
  SoutheastShippingStrategy,
  type ShippingStrategy,
} from './ShippingStrategy';

// Padrão Factory (GoF): concentra o mapeamento UF -> estratégia de frete.
// As estratégias são sem estado, então uma instância de cada pode ser
// compartilhada entre as requisições.
const STRATEGY_BY_STATE: Record<string, ShippingStrategy> = {};

const REGION_STATES: { strategy: ShippingStrategy; states: string[] }[] = [
  { strategy: new SoutheastShippingStrategy(), states: ['SP', 'RJ', 'MG', 'ES'] },
  { strategy: new SouthShippingStrategy(), states: ['PR', 'SC', 'RS'] },
  { strategy: new CenterWestShippingStrategy(), states: ['DF', 'GO', 'MT', 'MS'] },
  {
    strategy: new NortheastShippingStrategy(),
    states: ['BA', 'SE', 'AL', 'PE', 'PB', 'RN', 'CE', 'PI', 'MA'],
  },
  {
    strategy: new NorthShippingStrategy(),
    states: ['AM', 'PA', 'AC', 'AP', 'RO', 'RR', 'TO'],
  },
];

for (const { strategy, states } of REGION_STATES) {
  for (const state of states) STRATEGY_BY_STATE[state] = strategy;
}

export class ShippingStrategyFactory {
  static isValidState(state: string): boolean {
    return Object.prototype.hasOwnProperty.call(STRATEGY_BY_STATE, state.trim().toUpperCase());
  }

  static forState(state: string): ShippingStrategy {
    const normalized = state.trim().toUpperCase();
    const strategy = STRATEGY_BY_STATE[normalized];
    if (!strategy) throw new Error(`UF inválida: ${state}`);
    return strategy;
  }
}
