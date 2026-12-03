import { useRef, useState } from 'react';
import {
  BRAZILIAN_STATES,
  digitsOnly,
  formatCepInput,
  RESIDENCE_TYPES,
  STREET_TYPES,
} from '../adminUtils';
import { lookupCep } from '../cep';

export type AddressFormValue = {
  residenceType: string;
  streetType: string;
  street: string;
  number: string;
  neighborhood: string;
  zipCode: string;
  city: string;
  state: string;
  country: string;
  notes: string;
};

export function emptyAddressForm(overrides: Partial<AddressFormValue> = {}): AddressFormValue {
  return {
    residenceType: 'Casa',
    streetType: 'Rua',
    street: '',
    number: '',
    neighborhood: '',
    zipCode: '',
    city: '',
    state: 'SP',
    country: 'Brasil',
    notes: '',
    ...overrides,
  };
}

type AddressFieldsProps = {
  value: AddressFormValue;
  onChange: (field: keyof AddressFormValue, value: string) => void;
  /** Aplica vários campos de uma vez (usado pelo preenchimento por CEP). */
  onFill?: (patch: Partial<AddressFormValue>) => void;
  idPrefix: string;
};

type CepStatus = 'idle' | 'loading' | 'notfound' | 'error';

export function AddressFields({ value, onChange, onFill, idPrefix }: AddressFieldsProps) {
  const [cepStatus, setCepStatus] = useState<CepStatus>('idle');
  const pendingCep = useRef<string | null>(null);

  function handleZipChange(raw: string) {
    const masked = formatCepInput(raw);
    onChange('zipCode', masked);

    const digits = digitsOnly(masked);
    if (digits.length !== 8) {
      pendingCep.current = null;
      setCepStatus('idle');
      return;
    }
    if (pendingCep.current === digits) return;
    pendingCep.current = digits;
    void fillFromCep(digits);
  }

  async function fillFromCep(digits: string) {
    setCepStatus('loading');
    try {
      const address = await lookupCep(digits);
      if (pendingCep.current !== digits) return; // resposta antiga: o CEP já mudou
      if (!address) {
        setCepStatus('notfound');
        return;
      }

      const patch: Partial<AddressFormValue> = {};
      if (address.street) {
        patch.streetType = address.streetType;
        patch.street = address.street;
      }
      if (address.neighborhood) patch.neighborhood = address.neighborhood;
      if (address.city) patch.city = address.city;
      if (address.state) patch.state = address.state;

      if (Object.keys(patch).length === 0) {
        setCepStatus('notfound');
        return;
      }

      if (onFill) {
        onFill(patch);
      } else {
        (Object.keys(patch) as (keyof AddressFormValue)[]).forEach((field) => {
          onChange(field, patch[field] as string);
        });
      }
      setCepStatus('idle');
    } catch {
      if (pendingCep.current === digits) setCepStatus('error');
    }
  }
  return (
    <>
      <label className="field">
        <span>Tipo de residência *</span>
        <select
          id={`${idPrefix}-residence`}
          value={value.residenceType}
          onChange={(event) => onChange('residenceType', event.target.value)}
        >
          {RESIDENCE_TYPES.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Tipo de logradouro *</span>
        <select
          id={`${idPrefix}-streettype`}
          value={value.streetType}
          onChange={(event) => onChange('streetType', event.target.value)}
        >
          {STREET_TYPES.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label className="field field--span-2">
        <span>Logradouro *</span>
        <input
          id={`${idPrefix}-street`}
          value={value.street}
          onChange={(event) => onChange('street', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Número *</span>
        <input
          id={`${idPrefix}-number`}
          value={value.number}
          onChange={(event) => onChange('number', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Bairro *</span>
        <input
          id={`${idPrefix}-neighborhood`}
          value={value.neighborhood}
          onChange={(event) => onChange('neighborhood', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>CEP *</span>
        <input
          id={`${idPrefix}-zip`}
          value={value.zipCode}
          onChange={(event) => handleZipChange(event.target.value)}
          placeholder="00000-000"
          inputMode="numeric"
          maxLength={9}
          required
        />
      </label>
      {cepStatus !== 'idle' && (
        <p
          className={`muted small field--span-2${cepStatus === 'notfound' || cepStatus === 'error' ? ' text-danger' : ''}`}
          role="status"
          data-testid={`${idPrefix}-cep-status`}
        >
          {cepStatus === 'loading' && 'Buscando endereço pelo CEP…'}
          {cepStatus === 'notfound' && 'CEP não encontrado. Preencha o endereço manualmente.'}
          {cepStatus === 'error' && 'Não foi possível consultar o CEP. Preencha o endereço manualmente.'}
        </p>
      )}
      <label className="field">
        <span>Cidade *</span>
        <input
          id={`${idPrefix}-city`}
          value={value.city}
          onChange={(event) => onChange('city', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Estado *</span>
        <select
          id={`${idPrefix}-state`}
          value={value.state}
          onChange={(event) => onChange('state', event.target.value)}
        >
          {BRAZILIAN_STATES.map((uf) => (
            <option key={uf}>{uf}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>País *</span>
        <input
          id={`${idPrefix}-country`}
          value={value.country}
          onChange={(event) => onChange('country', event.target.value)}
          required
        />
      </label>
      <label className="field field--span-2">
        <span>Observações</span>
        <input
          id={`${idPrefix}-notes`}
          value={value.notes}
          onChange={(event) => onChange('notes', event.target.value)}
          placeholder="Opcional"
        />
      </label>
    </>
  );
}
