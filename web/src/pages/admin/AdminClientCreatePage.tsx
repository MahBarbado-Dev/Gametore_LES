import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiClientError } from '../../api';
import {
  digitsOnly,
  formatCardNumberInput,
  formatCpfInput,
  formatPhoneInput,
  GENDERS,
  PHONE_TYPES,
} from '../../adminUtils';
import { AddressFields, emptyAddressForm, type AddressFormValue } from '../../components/AddressFields';
import type { AddressType } from '../../types';

type Brand = { id: string; name: string };

type PersonalForm = {
  name: string;
  email: string;
  cpf: string;
  gender: string;
  birthDate: string;
  phoneType: string;
  phoneArea: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
};

type CardForm = {
  brandId: string;
  number: string;
  printedName: string;
  securityCode: string;
  label: string;
  preferred: boolean;
};

const emptyPersonal: PersonalForm = {
  name: '',
  email: '',
  cpf: '',
  gender: '',
  birthDate: '',
  phoneType: 'Celular',
  phoneArea: '',
  phoneNumber: '',
  password: '',
  confirmPassword: '',
};

const emptyCard: CardForm = {
  brandId: '',
  number: '',
  printedName: '',
  securityCode: '',
  label: '',
  preferred: true,
};

const ADDRESS_LABELS: Record<AddressType, string> = {
  RESIDENCIAL: 'Residencial',
  COBRANCA: 'Cobrança',
  ENTREGA: 'Entrega',
};

export function AdminClientCreatePage() {
  const navigate = useNavigate();
  const [personal, setPersonal] = useState<PersonalForm>(emptyPersonal);
  const [residential, setResidential] = useState<AddressFormValue>(emptyAddressForm());
  const [billing, setBilling] = useState<AddressFormValue>(emptyAddressForm());
  const [delivery, setDelivery] = useState<AddressFormValue>(emptyAddressForm());
  const [labels, setLabels] = useState<Record<AddressType, string>>({
    RESIDENCIAL: ADDRESS_LABELS.RESIDENCIAL,
    COBRANCA: ADDRESS_LABELS.COBRANCA,
    ENTREGA: ADDRESS_LABELS.ENTREGA,
  });
  const [sameBilling, setSameBilling] = useState(true);
  const [sameDelivery, setSameDelivery] = useState(true);
  const [includeCard, setIncludeCard] = useState(false);
  const [card, setCard] = useState<CardForm>(emptyCard);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<{ field: string; message: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!error) return;
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    errorRef.current?.focus({ preventScroll: true });
  }, [error]);

  useEffect(() => {
    api<{ brands: Brand[] }>('/admin/clients/options')
      .then((data) => setBrands(data.brands))
      .catch(() => setBrands([]));
  }, []);

  function setPersonalField<K extends keyof PersonalForm>(field: K, value: PersonalForm[K]) {
    setPersonal((current) => ({ ...current, [field]: value }));
  }

  function setLabel(type: AddressType, value: string) {
    setLabels((current) => ({ ...current, [type]: value }));
  }

  function updateResidential(field: keyof AddressFormValue, value: string) {
    const next = { ...residential, [field]: value };
    setResidential(next);
    if (sameBilling) setBilling({ ...next });
    if (sameDelivery) setDelivery({ ...next });
  }

  function applyResidentialPatch(patch: Partial<AddressFormValue>) {
    const next = { ...residential, ...patch };
    setResidential(next);
    if (sameBilling) setBilling({ ...next });
    if (sameDelivery) setDelivery({ ...next });
  }

  function toggleSameBilling(checked: boolean) {
    setSameBilling(checked);
    if (checked) setBilling({ ...residential });
  }

  function toggleSameDelivery(checked: boolean) {
    setSameDelivery(checked);
    if (checked) setDelivery({ ...residential });
  }

  function setCardField<K extends keyof CardForm>(field: K, value: CardForm[K]) {
    setCard((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setDetails([]);

    if (personal.password !== personal.confirmPassword) {
      setError('A confirmação da senha não confere.');
      return;
    }

    if (includeCard && (!card.brandId || !card.number.trim() || !card.printedName.trim() || card.securityCode.trim().length < 3)) {
      setError('Preencha os dados do cartão ou desmarque a opção de cadastrá-lo.');
      return;
    }

    const payload = {
      ...personal,
      cpf: digitsOnly(personal.cpf),
      phoneArea: digitsOnly(personal.phoneArea),
      phoneNumber: digitsOnly(personal.phoneNumber),
      residential: {
        ...residential,
        label: labels.RESIDENCIAL.trim() || undefined,
      },
      billing: {
        ...billing,
        label: labels.COBRANCA.trim() || undefined,
      },
      delivery: {
        ...delivery,
        label: labels.ENTREGA.trim() || undefined,
      },
      card: includeCard
        ? {
            ...card,
            number: digitsOnly(card.number),
            label: card.label.trim() || undefined,
          }
        : undefined,
    };

    setSubmitting(true);
    try {
      const data = await api<{ client: { id: string; code: string } }>('/admin/clients', {
        method: 'POST',
        body: payload,
      });
      navigate(`/admin/clientes/${data.client.id}`, {
        state: { created: true, code: data.client.code },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar o cliente.');
      if (err instanceof ApiClientError && err.details) setDetails(err.details);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração · Clientes</p>
          <h1>Novo cliente</h1>
          <p className="muted">
            Cadastro completo com dados pessoais, endereço residencial, cobrança, entrega e cartão opcional.
          </p>
        </div>
        <Link to="/admin/clientes" className="btn btn--ghost">
          Voltar à lista
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="admin-form" noValidate>
        <section className="panel">
          <header className="panel__header">
            <span className="step-number">1</span>
            <div>
              <h2>Dados pessoais</h2>
              <p className="muted small">Código, CPF e e-mail são únicos no sistema.</p>
            </div>
          </header>

          <div className="form-grid">
            <label className="field field--span-2">
              <span>Nome completo *</span>
              <input
                value={personal.name}
                onChange={(event) => setPersonalField('name', event.target.value)}
                required
                minLength={3}
                data-testid="client-name"
              />
            </label>
            <label className="field">
              <span>E-mail *</span>
              <input
                type="email"
                value={personal.email}
                onChange={(event) => setPersonalField('email', event.target.value)}
                required
                data-testid="client-email"
              />
            </label>
            <label className="field">
              <span>CPF *</span>
              <input
                value={personal.cpf}
                onChange={(event) => setPersonalField('cpf', formatCpfInput(event.target.value))}
                placeholder="000.000.000-00"
                inputMode="numeric"
                maxLength={14}
                required
                data-testid="client-cpf"
              />
            </label>
            <label className="field">
              <span>Gênero *</span>
              <select
                value={personal.gender}
                onChange={(event) => setPersonalField('gender', event.target.value)}
                required
                data-testid="client-gender"
              >
                <option value="">Selecione…</option>
                {GENDERS.map((gender) => (
                  <option key={gender}>{gender}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Data de nascimento *</span>
              <input
                type="date"
                value={personal.birthDate}
                onChange={(event) => setPersonalField('birthDate', event.target.value)}
                required
                data-testid="client-birthdate"
              />
            </label>
            <label className="field">
              <span>Tipo de telefone *</span>
              <select
                value={personal.phoneType}
                onChange={(event) => {
                  const phoneType = event.target.value;
                  setPersonal((current) => ({
                    ...current,
                    phoneType,
                    phoneNumber: formatPhoneInput(current.phoneNumber, phoneType),
                  }));
                }}
                data-testid="client-phonetype"
              >
                {PHONE_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>DDD *</span>
              <input
                value={personal.phoneArea}
                onChange={(event) => setPersonalField('phoneArea', digitsOnly(event.target.value).slice(0, 2))}
                placeholder="11"
                inputMode="numeric"
                maxLength={2}
                required
                data-testid="client-phonearea"
              />
            </label>
            <label className="field">
              <span>Telefone *</span>
              <input
                value={personal.phoneNumber}
                onChange={(event) =>
                  setPersonalField('phoneNumber', formatPhoneInput(event.target.value, personal.phoneType))
                }
                placeholder={personal.phoneType === 'Celular' ? '98888-7777' : '8888-7777'}
                inputMode="numeric"
                maxLength={personal.phoneType === 'Celular' ? 10 : 9}
                required
                data-testid="client-phonenumber"
              />
            </label>
          </div>
        </section>

        <section className="panel">
          <header className="panel__header">
            <span className="step-number">2</span>
            <div>
              <h2>Acesso ao sistema</h2>
              <p className="muted small">
                A senha deve ter ao menos 8 caracteres, com maiúscula, minúscula e símbolo.
              </p>
            </div>
          </header>

          <div className="form-grid">
            <label className="field">
              <span>Senha *</span>
              <input
                type="password"
                value={personal.password}
                onChange={(event) => setPersonalField('password', event.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                data-testid="client-password"
              />
            </label>
            <label className="field">
              <span>Confirmar senha *</span>
              <input
                type="password"
                value={personal.confirmPassword}
                onChange={(event) => setPersonalField('confirmPassword', event.target.value)}
                autoComplete="new-password"
                required
                data-testid="client-password-confirm"
              />
            </label>
          </div>
        </section>

        <section className="panel">
          <header className="panel__header">
            <span className="step-number">3</span>
            <div>
              <h2>Endereço residencial</h2>
              <p className="muted small">Obrigatório. Compõe o cadastro do cliente.</p>
            </div>
          </header>

          <div className="form-grid">
            <label className="field field--span-2">
              <span>Identificação do endereço</span>
              <input
                value={labels.RESIDENCIAL}
                onChange={(event) => setLabel('RESIDENCIAL', event.target.value)}
                placeholder="Ex.: Casa"
                data-testid="residential-label"
              />
            </label>
            <AddressFields
              value={residential}
              onChange={updateResidential}
              onFill={applyResidentialPatch}
              idPrefix="residential"
            />
          </div>
        </section>

        <section className="panel">
          <header className="panel__header">
            <span className="step-number">4</span>
            <div>
              <h2>Endereço de cobrança</h2>
              <p className="muted small">O cliente deve manter pelo menos um endereço de cobrança.</p>
            </div>
          </header>

          <div className="form-grid">
            <label className="field field--span-2">
              <span>Identificação do endereço</span>
              <input
                value={labels.COBRANCA}
                onChange={(event) => setLabel('COBRANCA', event.target.value)}
                placeholder="Ex.: Cobrança"
                data-testid="billing-label"
              />
            </label>
            <label className="check field--span-2">
              <input
                type="checkbox"
                checked={sameBilling}
                onChange={(event) => toggleSameBilling(event.target.checked)}
                data-testid="billing-same"
              />
              Usar o mesmo endereço residencial
            </label>

            {sameBilling ? (
              <p className="muted small field--span-2">
                Usando o endereço residencial informado acima.
              </p>
            ) : (
              <AddressFields
                value={billing}
                onChange={(field, value) => setBilling((current) => ({ ...current, [field]: value }))}
                onFill={(patch) => setBilling((current) => ({ ...current, ...patch }))}
                idPrefix="billing"
              />
            )}
          </div>
        </section>

        <section className="panel">
          <header className="panel__header">
            <span className="step-number">5</span>
            <div>
              <h2>Endereço de entrega</h2>
              <p className="muted small">O cliente deve manter pelo menos um endereço de entrega.</p>
            </div>
          </header>

          <div className="form-grid">
            <label className="field field--span-2">
              <span>Identificação do endereço</span>
              <input
                value={labels.ENTREGA}
                onChange={(event) => setLabel('ENTREGA', event.target.value)}
                placeholder="Ex.: Entrega"
                data-testid="delivery-label"
              />
            </label>
            <label className="check field--span-2">
              <input
                type="checkbox"
                checked={sameDelivery}
                onChange={(event) => toggleSameDelivery(event.target.checked)}
                data-testid="delivery-same"
              />
              Usar o mesmo endereço residencial
            </label>

            {sameDelivery ? (
              <p className="muted small field--span-2">
                Usando o endereço residencial informado acima.
              </p>
            ) : (
              <AddressFields
                value={delivery}
                onChange={(field, value) => setDelivery((current) => ({ ...current, [field]: value }))}
                onFill={(patch) => setDelivery((current) => ({ ...current, ...patch }))}
                idPrefix="delivery"
              />
            )}
          </div>
        </section>

        <section className="panel">
          <header className="panel__header">
            <span className="step-number">6</span>
            <div>
              <h2>Cartão de crédito</h2>
              <p className="muted small">
                Opcional. Apenas bandeira, nome impresso e últimos 4 dígitos são armazenados.
              </p>
            </div>
          </header>

          <label className="check">
            <input
              type="checkbox"
              checked={includeCard}
              onChange={(event) => setIncludeCard(event.target.checked)}
              data-testid="include-card"
            />
            Cadastrar um cartão para este cliente
          </label>

          {includeCard && (
            <div className="form-grid">
              <label className="field">
                <span>Bandeira *</span>
                <select
                  value={card.brandId}
                  onChange={(event) => setCardField('brandId', event.target.value)}
                  required
                  data-testid="card-brand"
                >
                  <option value="">Selecione…</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Número do cartão *</span>
                <input
                  value={card.number}
                  onChange={(event) => setCardField('number', formatCardNumberInput(event.target.value))}
                  placeholder="0000 0000 0000 0000"
                  inputMode="numeric"
                  maxLength={23}
                  required
                  data-testid="card-number"
                />
              </label>
              <label className="field">
                <span>Nome impresso *</span>
                <input
                  value={card.printedName}
                  onChange={(event) => setCardField('printedName', event.target.value)}
                  placeholder="COMO ESTÁ NO CARTÃO"
                  required
                  data-testid="card-printed-name"
                />
              </label>
              <label className="field">
                <span>Código de segurança *</span>
                <input
                  value={card.securityCode}
                  onChange={(event) => setCardField('securityCode', event.target.value)}
                  placeholder="CVV"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  data-testid="card-cvv"
                />
              </label>
              <label className="field">
                <span>Identificação do cartão</span>
                <input
                  value={card.label}
                  onChange={(event) => setCardField('label', event.target.value)}
                  placeholder="Ex.: Cartão principal"
                  data-testid="card-label"
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={card.preferred}
                  onChange={(event) => setCardField('preferred', event.target.checked)}
                  data-testid="card-preferred"
                />
                Definir como cartão preferido
              </label>
            </div>
          )}
        </section>

        {error && (
          <div
            ref={errorRef}
            className="alert alert--error"
            data-testid="client-form-error"
            role="alert"
            tabIndex={-1}
          >
            <strong>{error}</strong>
            {details.length > 0 && (
              <ul className="error-details">
                {details.map((detail) => (
                  <li key={`${detail.field}-${detail.message}`}>
                    {detail.field ? `${detail.field}: ` : ''}
                    {detail.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="admin-form__actions">
          <Link to="/admin/clientes" className="btn btn--ghost">
            Cancelar
          </Link>
          <button type="submit" className="btn btn--primary" disabled={submitting} data-testid="client-submit">
            {submitting ? 'Salvando…' : 'Cadastrar cliente'}
          </button>
        </div>
      </form>
    </section>
  );
}
