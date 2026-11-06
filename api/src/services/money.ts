// Formatação monetária. O cálculo de frete foi movido para
// services/shipping, que aplica os padrões Strategy e Factory.
export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
