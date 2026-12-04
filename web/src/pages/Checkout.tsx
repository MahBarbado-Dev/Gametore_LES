import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatBRL, toCents } from '../api';
import { formatCardNumberInput, formatCepInput } from '../adminUtils';
import { useCart } from '../CartContext';
import { CART_EXPIRED_NOTICE } from '../cartReservation';
import { lookupCep } from '../cep';
import { ReservationNotice } from '../components/ReservationNotice';
import { couponValueLabel } from '../coupons';
import type { CardInfo, Coupon, Order, ProfileData, Quote } from '../types';

type NewAddressForm = {
  label: string;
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

type NewCardForm = {
  brandId: string;
  number: string;
  printedName: string;
  securityCode: string;
  label: string;
  saveToProfile: boolean;
};

type PaymentLine = {
  key: string;
  kind: 'saved' | 'new';
  cardId?: string;
  newCard?: NewCardForm;
  amount: string;
  brandName: string;
  last4: string;
};

const emptyAddress: NewAddressForm = {
  label: '',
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
};

const emptyCard: NewCardForm = {
  brandId: '',
  number: '',
  printedName: '',
  securityCode: '',
  label: '',
  saveToProfile: false,
};

function amountInputValue(cents: number) {
  return (Math.max(0, cents) / 100).toFixed(2).replace('.', ',');
}

function splitAmountInputs(totalCents: number, parts: number) {
  if (parts <= 0) return [];
  const total = Math.max(0, totalCents);
  const base = Math.floor(total / parts);
  const remainder = total % parts;
  return Array.from({ length: parts }, (_, index) =>
    amountInputValue(base + (index < remainder ? 1 : 0)),
  );
}

const BRAZILIAN_STATES = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

export function Checkout() {
  const { cart, refresh, clearLocal } = useCart();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [addressMode, setAddressMode] = useState<'saved' | 'new'>('saved');
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [newAddress, setNewAddress] = useState<NewAddressForm>(emptyAddress);
  const [saveAddress, setSaveAddress] = useState(false);
  const [selectedCoupons, setSelectedCoupons] = useState<string[]>([]);
  const [paymentLines, setPaymentLines] = useState<PaymentLine[]>([]);
  const [newCard, setNewCard] = useState<NewCardForm>(emptyCard);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [expiredNotice, setExpiredNotice] = useState(false);
  const [cepStatus, setCepStatus] = useState<'idle' | 'loading' | 'notfound' | 'error'>('idle');
  const cepSeq = useRef(0);

  useEffect(() => {
    refresh()
      .then((data) => {
        if (data.expired) setExpiredNotice(true);
      })
      .catch(() => setQuoteError('Não foi possível carregar o carrinho.'));
    api<ProfileData>('/profile')
      .then((data) => {
        setProfile(data);
        const deliveryAddresses = data.addresses.filter((address) => address.type === 'ENTREGA');
        if (deliveryAddresses.length > 0) {
          setSelectedAddressId(deliveryAddresses[0].id);
          setAddressMode('saved');
        } else {
          setAddressMode('new');
        }
      })
      .catch((error) => setProfileError(error instanceof Error ? error.message : 'Erro ao carregar perfil.'));
  }, []);

  const subtotalCents = cart?.subtotalCents ?? 0;
  const itemCount = cart?.itemCount ?? 0;
  const couponKey = selectedCoupons.join(',');

  useEffect(() => {
    if (itemCount === 0) return;
    if (addressMode === 'saved' && !selectedAddressId) return;
    if (addressMode === 'new' && !/^[A-Z]{2}$/.test(newAddress.state)) {
      setQuote(null);
      return;
    }

    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError(null);

    const body =
      addressMode === 'saved'
        ? { addressId: selectedAddressId, couponIds: selectedCoupons }
        : { state: newAddress.state, couponIds: selectedCoupons };

    api<Quote>('/checkout/quote', { method: 'POST', body })
      .then((data) => {
        if (!cancelled) setQuote(data);
      })
      .catch((error) => {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(error instanceof Error ? error.message : 'Erro ao calcular o frete.');
        }
      })
      .finally(() => {
        if (!cancelled) setQuoteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [subtotalCents, itemCount, addressMode, selectedAddressId, newAddress.state, couponKey]);

  const remaining = quote?.remainingCents ?? 0;
  const allocated = paymentLines.reduce((sum, line) => {
    const cents = toCents(line.amount);
    return sum + (Number.isFinite(cents) ? cents : 0);
  }, 0);
  const difference = remaining - allocated;
  const allocationOk =
    quote !== null &&
    !quote.couponIssue &&
    difference === 0 &&
    (remaining > 0 ? paymentLines.length > 0 : paymentLines.length === 0);

  function setAddressField<K extends keyof NewAddressForm>(field: K, value: NewAddressForm[K]) {
    setNewAddress((current) => ({ ...current, [field]: value }));
  }

  async function handleZipChange(raw: string) {
    const masked = formatCepInput(raw);
    setAddressField('zipCode', masked);
    const digits = masked.replace(/\D/g, '');
    if (digits.length !== 8) {
      setCepStatus('idle');
      return;
    }

    const seq = ++cepSeq.current;
    setCepStatus('loading');
    try {
      const address = await lookupCep(digits);
      if (seq !== cepSeq.current) return;
      if (!address) {
        setCepStatus('notfound');
        return;
      }
      setNewAddress((current) => ({
        ...current,
        streetType: address.streetType === 'Outro' ? current.streetType : address.streetType,
        street: address.street || current.street,
        neighborhood: address.neighborhood || current.neighborhood,
        city: address.city || current.city,
        state: address.state || current.state,
      }));
      setCepStatus('idle');
    } catch {
      if (seq === cepSeq.current) setCepStatus('error');
    }
  }

  function toggleCoupon(coupon: Coupon) {
    setSubmitError(null);
    setSelectedCoupons((current) => {
      if (current.includes(coupon.id)) return current.filter((id) => id !== coupon.id);
      if (coupon.type === 'PROMOCIONAL') {
        const selectedPromo = profile?.coupons.some(
          (item) => item.type === 'PROMOCIONAL' && current.includes(item.id),
        );
        if (selectedPromo) {
          setSubmitError('Apenas um cupom promocional pode ser utilizado por compra (RN0033).');
          return current;
        }
      }
      return [...current, coupon.id];
    });
  }

  function appendPaymentLine(line: Omit<PaymentLine, 'amount'>) {
    setPaymentLines((current) => {
      const next: PaymentLine[] = [...current, { ...line, amount: '' }];
      const shares = splitAmountInputs(remaining, next.length);
      return next.map((item, index) => ({ ...item, amount: shares[index] }));
    });
  }

  function addSavedCard(card: CardInfo) {
    if (paymentLines.some((line) => line.cardId === card.id)) return;
    setSubmitError(null);
    appendPaymentLine({
      key: `saved-${card.id}`,
      kind: 'saved',
      cardId: card.id,
      brandName: card.brandName,
      last4: card.last4,
    });
  }

  function addNewCard() {
    setSubmitError(null);
    const digits = newCard.number.replace(/\D/g, '');
    if (digits.length < 13 || !newCard.printedName.trim() || newCard.securityCode.trim().length < 3) {
      setSubmitError('Informe número, nome impresso e código de segurança do novo cartão.');
      return;
    }
    if (!newCard.brandId) {
      setSubmitError('Selecione a bandeira do novo cartão.');
      return;
    }
    const brand = profile?.brands.find((item) => item.id === newCard.brandId);
    appendPaymentLine({
      key: `new-${Date.now()}`,
      kind: 'new',
      newCard: { ...newCard, number: digits, printedName: newCard.printedName.trim().toUpperCase() },
      brandName: brand?.name ?? 'Cartão',
      last4: digits.slice(-4),
    });
    setNewCard((current) => ({ ...emptyCard, brandId: current.brandId }));
  }

  function updateLineAmount(key: string, amount: string) {
    setPaymentLines((current) => current.map((line) => (line.key === key ? { ...line, amount } : line)));
  }

  function removeLine(key: string) {
    setPaymentLines((current) => current.filter((line) => line.key !== key));
  }

  async function handleExpire() {
    setExpiredNotice(true);
    setQuote(null);
    setQuoteError(null);
    setSubmitError(null);
    await refresh().catch(() => undefined);
  }

  async function finalizeOrder() {
    if (!quote) return;
    setSubmitError(null);

    if (addressMode === 'new') {
      const required: [keyof NewAddressForm, string][] = [
        ['street', 'logradouro'],
        ['number', 'número'],
        ['neighborhood', 'bairro'],
        ['zipCode', 'CEP'],
        ['city', 'cidade'],
        ['country', 'país'],
      ];
      for (const [field, label] of required) {
        if (!newAddress[field].trim()) {
          setSubmitError(`Preencha o campo ${label} do endereço.`);
          return;
        }
      }
      if (saveAddress && !newAddress.label.trim()) {
        setSubmitError('Informe um nome curto para salvar o novo endereço no perfil.');
        return;
      }
    }

    if (!allocationOk) {
      setSubmitError(
        remaining > 0
          ? `Distribua os cartões até cobrir ${formatBRL(remaining)}.`
          : 'Os cupons já cobrem a compra. Remova os cartões adicionados.',
      );
      return;
    }

    if (paymentLines.some((line) => !Number.isFinite(toCents(line.amount)) || toCents(line.amount) <= 0)) {
      setSubmitError('Informe um valor válido para cada cartão.');
      return;
    }

    const cards = paymentLines.map((line) => {
      const amountCents = toCents(line.amount);
      if (line.kind === 'saved') return { cardId: line.cardId, amountCents };
      const card = line.newCard!;
      return {
        newCard: {
          brandId: card.brandId,
          number: card.number,
          printedName: card.printedName,
          securityCode: card.securityCode,
          label: card.label,
          saveToProfile: card.saveToProfile,
        },
        amountCents,
      };
    });

    const addressPayload =
      addressMode === 'saved'
        ? { addressId: selectedAddressId }
        : {
            newAddress: {
              label: saveAddress ? newAddress.label : '',
              residenceType: newAddress.residenceType,
              streetType: newAddress.streetType,
              street: newAddress.street,
              number: newAddress.number,
              neighborhood: newAddress.neighborhood,
              zipCode: newAddress.zipCode,
              city: newAddress.city,
              state: newAddress.state,
              country: newAddress.country,
              notes: newAddress.notes,
            },
            saveAddressToProfile: saveAddress,
          };

    setSubmitting(true);
    try {
      const data = await api<{ order: Order }>('/checkout/orders', {
        method: 'POST',
        body: { ...addressPayload, couponIds: selectedCoupons, cards },
      });
      clearLocal();
      navigate(`/orders/${data.order.id}?created=1`);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Não foi possível finalizar a compra.');
    } finally {
      setSubmitting(false);
    }
  }

  if (cart && cart.items.length === 0) {
    return (
      <section>
        <div className="page-heading">
          <h1>Finalizar compra</h1>
        </div>
        <div className="empty-state">
          {expiredNotice ? (
            <>
              <h2>Reserva expirada</h2>
              <p className="alert alert--warning" data-testid="checkout-expired">
                {CART_EXPIRED_NOTICE}
              </p>
            </>
          ) : (
            <h2>Não há itens para finalizar</h2>
          )}
          <p className="muted">Adicione jogos ao carrinho antes de iniciar o checkout.</p>
          <Link to="/" className="btn btn--primary">
            Ver catálogo
          </Link>
        </div>
      </section>
    );
  }

  if (!profile) {
    return <p className="muted">{profileError ?? 'Carregando dados do checkout…'}</p>;
  }

  const deliveryAddresses = profile.addresses.filter((address) => address.type === 'ENTREGA');

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Finalizar compra</h1>
          <p className="muted">Confira o endereço, aplique cupons e escolha como pagar.</p>
        </div>
        <Link to="/cart" className="btn btn--ghost">
          Voltar ao carrinho
        </Link>
      </div>

      {profileError && <p className="alert alert--error">{profileError}</p>}

      <div className="checkout-layout">
        <div className="checkout-column">
          <section className="panel">
            <header className="panel__header">
              <span className="step-number">1</span>
              <div>
                <h2>Endereço de entrega</h2>
                <p className="muted small">Escolha um endereço do perfil ou cadastre um novo.</p>
              </div>
            </header>

            <div className="choice-list">
              {deliveryAddresses.map((address) => (
                <label
                  key={address.id}
                  className={`choice ${addressMode === 'saved' && selectedAddressId === address.id ? 'is-selected' : ''}`}
                  data-testid="address-option"
                >
                  <input
                    type="radio"
                    name="address"
                    checked={addressMode === 'saved' && selectedAddressId === address.id}
                    onChange={() => {
                      setAddressMode('saved');
                      setSelectedAddressId(address.id);
                    }}
                    data-testid={`address-${address.label}`}
                  />
                  <span>
                    <strong>{address.label}</strong>
                    <span className="muted small">
                      {address.streetType} {address.street}, {address.number} — {address.neighborhood},{' '}
                      {address.city}/{address.state} — CEP {address.zipCode}
                    </span>
                  </span>
                </label>
              ))}

              <label className={`choice ${addressMode === 'new' ? 'is-selected' : ''}`} data-testid="address-option">
                <input
                  type="radio"
                  name="address"
                  checked={addressMode === 'new'}
                  onChange={() => setAddressMode('new')}
                  data-testid="address-new"
                />
                <span>
                  <strong>Novo endereço</strong>
                  <span className="muted small">Cadastrar um endereço agora</span>
                </span>
              </label>
            </div>

            {addressMode === 'new' && (
              <div className="form-grid">
                <label className="field">
                  <span>Tipo de residência *</span>
                  <select
                    value={newAddress.residenceType}
                    onChange={(event) => setAddressField('residenceType', event.target.value)}
                    data-testid="address-residence"
                  >
                    <option>Casa</option>
                    <option>Apartamento</option>
                    <option>Kitnet</option>
                    <option>Outro</option>
                  </select>
                </label>
                <label className="field">
                  <span>Tipo de logradouro *</span>
                  <select
                    value={newAddress.streetType}
                    onChange={(event) => setAddressField('streetType', event.target.value)}
                    data-testid="address-streettype"
                  >
                    <option>Rua</option>
                    <option>Avenida</option>
                    <option>Alameda</option>
                    <option>Rodovia</option>
                    <option>Outro</option>
                  </select>
                </label>
                <label className="field field--span-2">
                  <span>Logradouro *</span>
                  <input
                    value={newAddress.street}
                    onChange={(event) => setAddressField('street', event.target.value)}
                    data-testid="address-street"
                  />
                </label>
                <label className="field">
                  <span>Número *</span>
                  <input
                    value={newAddress.number}
                    onChange={(event) => setAddressField('number', event.target.value)}
                    data-testid="address-number"
                  />
                </label>
                <label className="field">
                  <span>Bairro *</span>
                  <input
                    value={newAddress.neighborhood}
                    onChange={(event) => setAddressField('neighborhood', event.target.value)}
                    data-testid="address-neighborhood"
                  />
                </label>
                <label className="field">
                  <span>CEP *</span>
                  <input
                    value={newAddress.zipCode}
                    onChange={(event) => handleZipChange(event.target.value)}
                    placeholder="00000-000"
                    inputMode="numeric"
                    maxLength={9}
                    data-testid="address-zip"
                  />
                </label>
                <label className="field">
                  <span>Cidade *</span>
                  <input
                    value={newAddress.city}
                    onChange={(event) => setAddressField('city', event.target.value)}
                    data-testid="address-city"
                  />
                </label>
                <label className="field">
                  <span>Estado *</span>
                  <select
                    value={newAddress.state}
                    onChange={(event) => setAddressField('state', event.target.value)}
                    data-testid="address-state"
                  >
                    {BRAZILIAN_STATES.map((uf) => (
                      <option key={uf}>{uf}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>País *</span>
                  <input
                    value={newAddress.country}
                    onChange={(event) => setAddressField('country', event.target.value)}
                    data-testid="address-country"
                  />
                </label>
                <label className="field field--span-2">
                  <span>Observações</span>
                  <input
                    value={newAddress.notes}
                    onChange={(event) => setAddressField('notes', event.target.value)}
                    placeholder="Opcional"
                    data-testid="address-notes"
                  />
                </label>

                <label className="check">
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(event) => setSaveAddress(event.target.checked)}
                    data-testid="save-address"
                  />
                  Incorporar este endereço ao meu perfil
                </label>

                {saveAddress && (
                  <label className="field field--span-2">
                    <span>Nome do endereço *</span>
                    <input
                      value={newAddress.label}
                      onChange={(event) => setAddressField('label', event.target.value)}
                      placeholder="Ex.: Casa dos pais"
                      data-testid="address-label"
                    />
                  </label>
                )}
              </div>
            )}

            {addressMode === 'new' && cepStatus !== 'idle' && (
              <p
                role="status"
                className={`muted small${cepStatus === 'notfound' || cepStatus === 'error' ? ' text-danger' : ''}`}
                data-testid="checkout-cep-status"
              >
                {cepStatus === 'loading' && 'Buscando endereço pelo CEP…'}
                {cepStatus === 'notfound' && 'CEP não encontrado. Preencha o endereço manualmente.'}
                {cepStatus === 'error' && 'Não foi possível consultar o CEP agora. Preencha manualmente.'}
              </p>
            )}

            <p className="muted small">
              Frete: {quote && !quote.requiresAddress ? formatBRL(quote.shippingCents) : 'informe o endereço para calcular'}
              {quoteLoading && ' · calculando…'}
            </p>
            {quoteError && (
              <p className="alert alert--error" data-testid="quote-error">
                {quoteError}
              </p>
            )}
          </section>

          <section className="panel">
            <header className="panel__header">
              <span className="step-number">2</span>
              <div>
                <h2>Cupons</h2>
                <p className="muted small">Um cupom promocional por compra. Cupons podem cobrir todo o pedido.</p>
              </div>
            </header>

            {profile.coupons.length === 0 ? (
              <p className="muted">Nenhum cupom disponível.</p>
            ) : (
              <div className="coupon-list">
                {profile.coupons.map((coupon) => (
                  <label className="coupon" key={coupon.id}>
                    <input
                      type="checkbox"
                      checked={selectedCoupons.includes(coupon.id)}
                      onChange={() => toggleCoupon(coupon)}
                      data-testid={`coupon-${coupon.code}`}
                    />
                    <span className="coupon__code">{coupon.code}</span>
                    <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                      {coupon.type === 'TROCA' ? 'Troca' : 'Desconto'}
                    </span>
                    <strong>{couponValueLabel(coupon)}</strong>
                  </label>
                ))}
              </div>
            )}

            {quote?.couponIssue && (
              <p className="alert alert--warning" data-testid="coupon-issue">
                {quote.couponIssue}
              </p>
            )}
          </section>

          <section className="panel">
            <header className="panel__header">
              <span className="step-number">3</span>
              <div>
                <h2>Pagamento</h2>
                <p className="muted small">
                  Use um ou mais cartões. Ao adicionar outro cartão, o valor do pedido é dividido
                  igualmente entre eles. Cada cartão precisa de pelo menos R$ 10,00, com ou sem cupom.
                </p>
              </div>
            </header>

            <div className="saved-cards">
              {profile.cards.map((card) => {
                const inUse = paymentLines.some((line) => line.cardId === card.id);
                return (
                  <div className="saved-card" key={card.id}>
                    <div>
                      <strong>{card.brandName}</strong>
                      <span className="muted small"> •••• {card.last4}</span>
                      <p className="muted small">{card.printedName}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => addSavedCard(card)}
                      disabled={inUse}
                      data-testid={`use-card-${card.last4}`}
                    >
                      {inUse ? 'Em uso' : 'Usar este cartão'}
                    </button>
                  </div>
                );
              })}
            </div>

            {paymentLines.length > 0 && (
              <>
                <div className="payment-lines">
                  {paymentLines.map((line) => (
                    <div className="payment-line" key={line.key}>
                      <div>
                        <strong>
                          {line.brandName} •••• {line.last4}
                        </strong>
                        <span className="muted small">{line.kind === 'new' ? 'Novo cartão' : 'Cartão do perfil'}</span>
                      </div>
                      <label className="field field--inline">
                        <span>Valor (R$)</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={line.amount}
                          onChange={(event) => updateLineAmount(line.key, event.target.value)}
                          data-testid="card-amount"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => removeLine(line.key)}
                        data-testid="remove-card"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </div>

                <div className="payment-balance" data-testid="payment-balance">
                  <div>
                    <span className="muted small">Total a pagar</span>
                    <strong>{formatBRL(remaining)}</strong>
                  </div>
                  <div>
                    <span className="muted small">Distribuído nos cartões</span>
                    <strong data-testid="payment-allocated">{formatBRL(allocated)}</strong>
                  </div>
                  <div>
                    <span className="muted small">
                      {difference < 0 ? 'Excede o total em' : 'Falta alocar'}
                    </span>
                    <strong
                      className={
                        difference === 0
                          ? 'payment-balance__ok'
                          : difference > 0
                            ? 'payment-balance__pending'
                            : 'payment-balance__excess'
                      }
                      data-testid="payment-missing"
                    >
                      {difference === 0 ? 'Valor completo' : formatBRL(Math.abs(difference))}
                    </strong>
                  </div>
                </div>
              </>
            )}

            <div className="new-card">
              <h3>Adicionar novo cartão</h3>
              <div className="form-grid">
                <label className="field field--span-2">
                  <span>Número do cartão *</span>
                  <input
                    value={newCard.number}
                    onChange={(event) =>
                      setNewCard((current) => ({ ...current, number: formatCardNumberInput(event.target.value) }))
                    }
                    placeholder="0000 0000 0000 0000"
                    inputMode="numeric"
                    maxLength={23}
                    data-testid="new-card-number"
                  />
                </label>
                <label className="field field--span-2">
                  <span>Nome impresso *</span>
                  <input
                    value={newCard.printedName}
                    onChange={(event) => setNewCard((current) => ({ ...current, printedName: event.target.value }))}
                    placeholder="COMO ESTÁ NO CARTÃO"
                    data-testid="new-card-name"
                  />
                </label>
                <label className="field">
                  <span>Bandeira *</span>
                  <select
                    value={newCard.brandId}
                    onChange={(event) => setNewCard((current) => ({ ...current, brandId: event.target.value }))}
                    data-testid="new-card-brand"
                  >
                    <option value="">Selecione</option>
                    {profile.brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Código de segurança *</span>
                  <input
                    value={newCard.securityCode}
                    onChange={(event) => setNewCard((current) => ({ ...current, securityCode: event.target.value }))}
                    placeholder="CVV"
                    inputMode="numeric"
                    data-testid="new-card-cvv"
                  />
                </label>
                <label className="field field--span-2">
                  <span>Nome do cartão (opcional)</span>
                  <input
                    value={newCard.label}
                    onChange={(event) => setNewCard((current) => ({ ...current, label: event.target.value }))}
                    placeholder="Ex.: Cartão virtual"
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={newCard.saveToProfile}
                    onChange={(event) =>
                      setNewCard((current) => ({ ...current, saveToProfile: event.target.checked }))
                    }
                    data-testid="save-card"
                  />
                  Incorporar este cartão ao meu perfil
                </label>
              </div>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={addNewCard}
                data-testid="add-new-card"
              >
                Usar este cartão
              </button>
            </div>
          </section>

          {submitError && (
            <p className="alert alert--error" data-testid="checkout-error">
              {submitError}
            </p>
          )}
        </div>

        <aside className="summary-card summary-card--sticky">
          <h2>Resumo do pedido</h2>
          <ReservationNotice expiresAt={cart?.expiresAt ?? null} onExpire={handleExpire} />
          <ul className="summary-items">
            {cart?.items.map((item) => (
              <li key={item.id}>
                <span>
                  {item.quantity}× {item.title}
                </span>
                <strong>{formatBRL(item.lineTotalCents)}</strong>
              </li>
            ))}
          </ul>

          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatBRL(quote?.subtotalCents ?? subtotalCents)}</span>
          </div>
          <div className="summary-row">
            <span>Frete</span>
            <span data-testid="checkout-shipping">
              {quote ? formatBRL(quote.shippingCents) : '—'}
            </span>
          </div>
          <div className="summary-row summary-row--total">
            <span>Total do pedido</span>
            <strong data-testid="checkout-total">{quote ? formatBRL(quote.totalCents) : '—'}</strong>
          </div>
          <div className="summary-row">
            <span>Cupons</span>
            <span data-testid="checkout-coupons">
              {quote?.couponAppliedCents ? `− ${formatBRL(quote.couponAppliedCents)}` : '—'}
            </span>
          </div>
          {quote && quote.exchangeCouponCents > 0 && (
            <div className="summary-row summary-row--highlight">
              <span>Cupom de troca a gerar</span>
              <strong data-testid="checkout-exchange">{formatBRL(quote.exchangeCouponCents)}</strong>
            </div>
          )}
          <div className="summary-row summary-row--remaining">
            <span>Restante para pagar</span>
            <strong data-testid="checkout-remaining">{formatBRL(remaining)}</strong>
          </div>

          {paymentLines.length > 0 && difference !== 0 && (
            <p className={`alert ${difference > 0 ? 'alert--warning' : 'alert--error'}`}>
              {difference > 0
                ? `Faltam ${formatBRL(difference)} para cobrir o pedido.`
                : `Os cartões excedem o valor do pedido em ${formatBRL(Math.abs(difference))}.`}
            </p>
          )}

          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={finalizeOrder}
            disabled={submitting || !quote || Boolean(quote.couponIssue) || !allocationOk}
            data-testid="finalize-order"
          >
            {submitting ? 'Finalizando…' : 'Finalizar compra'}
          </button>
          <p className="muted small">
            O pedido será registrado com status <strong>EM ABERTO</strong>.
          </p>
        </aside>
      </div>
    </section>
  );
}
