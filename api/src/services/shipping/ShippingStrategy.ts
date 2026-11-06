// Padrão Strategy (GoF): cada região de entrega é uma estratégia de cálculo
// de frete intercambiável. O restante da aplicação depende apenas desta
// interface, não das tarifas concretas.
export interface ShippingStrategy {
  readonly regionName: string;
  readonly baseCents: number;
  calculate(itemCount: number): number;
}

// Critério de frete adotado (o DRS não define fórmula):
// taxa fixa por região do estado de entrega + R$ 2,50 por item.
export const PER_ITEM_CENTS = 250;

export abstract class RegionShippingStrategy implements ShippingStrategy {
  abstract readonly regionName: string;
  abstract readonly baseCents: number;

  calculate(itemCount: number): number {
    if (!Number.isInteger(itemCount) || itemCount < 0) {
      throw new Error(`Quantidade de itens inválida: ${itemCount}`);
    }
    return this.baseCents + PER_ITEM_CENTS * itemCount;
  }
}

export class SoutheastShippingStrategy extends RegionShippingStrategy {
  readonly regionName = 'Sudeste';
  readonly baseCents = 990;
}

export class SouthShippingStrategy extends RegionShippingStrategy {
  readonly regionName = 'Sul';
  readonly baseCents = 1290;
}

export class CenterWestShippingStrategy extends RegionShippingStrategy {
  readonly regionName = 'Centro-Oeste';
  readonly baseCents = 1590;
}

export class NortheastShippingStrategy extends RegionShippingStrategy {
  readonly regionName = 'Nordeste';
  readonly baseCents = 1890;
}

export class NorthShippingStrategy extends RegionShippingStrategy {
  readonly regionName = 'Norte';
  readonly baseCents = 2290;
}
