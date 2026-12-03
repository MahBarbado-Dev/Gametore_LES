import type { Address, AddressType } from './types';

export const GENDERS = ['Feminino', 'Masculino', 'Outro', 'Prefiro não informar'];
export const PHONE_TYPES = ['Celular', 'Residencial', 'Comercial'];
export const RESIDENCE_TYPES = ['Casa', 'Apartamento', 'Kitnet', 'Outro'];
export const STREET_TYPES = ['Rua', 'Avenida', 'Alameda', 'Rodovia', 'Outro'];

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

export const ADDRESS_TYPE_OPTIONS: { value: AddressType; label: string }[] = [
  { value: 'RESIDENCIAL', label: 'Residencial' },
  { value: 'COBRANCA', label: 'Cobrança' },
  { value: 'ENTREGA', label: 'Entrega' },
];

export const ADDRESS_TYPE_LABELS: Record<AddressType, string> = {
  RESIDENCIAL: 'Residencial',
  COBRANCA: 'Cobrança',
  ENTREGA: 'Entrega',
};

export const ADDRESS_TYPE_TAG_CLASS: Record<AddressType, string> = {
  RESIDENCIAL: 'tag--blue',
  COBRANCA: 'tag--amber',
  ENTREGA: 'tag--green',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  CLIENT_CREATED: 'Cliente cadastrado',
  CLIENT_UPDATED: 'Dados cadastrais atualizados',
  CLIENT_PASSWORD_RESET: 'Senha redefinida pelo administrador',
  CLIENT_INACTIVATED: 'Cliente inativado',
  CLIENT_REACTIVATED: 'Cliente reativado',
  CLIENT_ADDRESS_CREATED: 'Endereço adicionado',
  CLIENT_ADDRESS_UPDATED: 'Endereço atualizado',
  CLIENT_ADDRESS_DELETED: 'Endereço removido',
  CLIENT_CARD_CREATED: 'Cartão adicionado',
  CLIENT_CARD_UPDATED: 'Cartão atualizado',
  CLIENT_CARD_DELETED: 'Cartão removido',
  ORDER_CREATED: 'Pedido criado',
  ORDER_STATUS_CHANGED: 'Status do pedido alterado',
  ORDER_EXCHANGE_REQUESTED: 'Troca solicitada',
  ORDER_EXCHANGE_UPDATED: 'Troca atualizada',
  PRODUCT_STOCK_INCREMENTED: 'Estoque recomposto por troca',
  COUPON_USED: 'Cupom utilizado',
  COUPON_ISSUED: 'Cupom emitido pelo administrador',
  EXCHANGE_COUPON_CREATED: 'Cupom de troca gerado',
};

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Formata o CPF enquanto o usuário digita (máscara 000.000.000-00). */
export function formatCpfInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

/** Formata o telefone enquanto o usuário digita, conforme o tipo escolhido. */
export function formatPhoneInput(value: string, phoneType = 'Celular'): string {
  const isMobile = phoneType === 'Celular';
  const digits = digitsOnly(value).slice(0, isMobile ? 9 : 8);
  const prefix = isMobile ? 5 : 4;
  if (digits.length <= prefix) return digits;
  return `${digits.slice(0, prefix)}-${digits.slice(prefix)}`;
}

/** Formata o CEP enquanto o usuário digita (máscara 00000-000). */
export function formatCepInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** Formata o número do cartão em blocos de 4 dígitos, sem validar o número. */
export function formatCardNumberInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Separa o tipo de logradouro ("Avenida Paulista" vira "Avenida" + "Paulista"). */
export function splitStreetType(logradouro: string): { streetType: string; street: string } {
  const trimmed = logradouro.trim();
  const match = trimmed.match(/^(avenida|av\.?|rua|r\.?|alameda|al\.?|rodovia|rod\.?)\s+(.+)$/i);
  if (!match) return { streetType: 'Outro', street: trimmed };
  const prefix = match[1].toLowerCase().replace(/\.$/, '');
  const names: Record<string, string> = {
    avenida: 'Avenida',
    av: 'Avenida',
    rua: 'Rua',
    r: 'Rua',
    alameda: 'Alameda',
    al: 'Alameda',
    rodovia: 'Rodovia',
    rod: 'Rodovia',
  };
  return { streetType: names[prefix] ?? 'Outro', street: match[2].trim() };
}

export function formatCpf(cpf: string | null | undefined): string {
  if (!cpf) return '—';
  const digits = digitsOnly(cpf);
  if (digits.length !== 11) return cpf;
  return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

export function formatPhone(
  area: string | null | undefined,
  number: string | null | undefined,
): string {
  const digits = digitsOnly(number ?? '');
  if (!area || !digits) return '—';
  if (digits.length === 9) return `(${area}) ${digits.slice(0, 5)}-${digits.slice(5)}`;
  if (digits.length === 8) return `(${area}) ${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `(${area}) ${digits}`;
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export function formatAddressLine(address: Address): string {
  const notes = address.notes ? ` · ${address.notes}` : '';
  return `${address.streetType} ${address.street}, ${address.number} — ${address.neighborhood}, ${address.city}/${address.state} — CEP ${address.zipCode}${notes}`;
}
