import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../AuthContext';
import { api, ApiClientError } from '../api';
import {
  ADDRESS_TYPE_LABELS,
  ADDRESS_TYPE_OPTIONS,
  ADDRESS_TYPE_TAG_CLASS,
  digitsOnly,
  formatAddressLine,
  formatCardNumberInput,
  formatCpf,
  formatCpfInput,
  formatDateOnly,
  formatPhone,
  formatPhoneInput,
  GENDERS,
  PHONE_TYPES,
} from '../adminUtils';
import { AddressFields, emptyAddressForm, type AddressFormValue } from '../components/AddressFields';
import { couponValueLabel } from '../coupons';
import type { AddressType, ProfileData } from '../types';

type PersonalForm = {
  name: string;
  email: string;
  cpf: string;
  gender: string;
  birthDate: string;
  phoneType: string;
  phoneArea: string;
  phoneNumber: string;
};

type AddressEditor = {
  id: string | null;
  label: string;
  type: AddressType;
  value: AddressFormValue;
};

type CardDraft = {
  brandId: string;
  number: string;
  printedName: string;
  securityCode: string;
  label: string;
  preferred: boolean;
};

const emptyCard: CardDraft = {
  brandId: '',
  number: '',
  printedName: '',
  securityCode: '',
  label: '',
  preferred: false,
};

function personalFromProfile(profile: ProfileData): PersonalForm {
  const { client } = profile;
  return {
    name: client.name,
    email: client.email,
    cpf: client.cpf ?? '',
    gender: client.gender ?? '',
    birthDate: client.birthDate ? client.birthDate.slice(0, 10) : '',
    phoneType: client.phoneType ?? 'Celular',
    phoneArea: client.phoneArea ?? '',
    phoneNumber: client.phoneNumber ?? '',
  };
}

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.details && error.details.length > 0) {
      return `${error.message} ${error.details.map((detail) => detail.message).join(' ')}`;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

export function ProfilePage() {
  const { refresh } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [personal, setPersonal] = useState<PersonalForm | null>(null);
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [addressEditor, setAddressEditor] = useState<AddressEditor | null>(null);
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [cardDraft, setCardDraft] = useState<CardDraft>(emptyCard);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    password: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<ProfileData>('/profile');
      setProfile(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(describeError(error, 'Erro ao carregar perfil.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function startEditingPersonal() {
    if (!profile) return;
    setPersonal(personalFromProfile(profile));
    setEditingPersonal(true);
    setActionError(null);
    setNotice(null);
  }

  async function savePersonal(event: FormEvent) {
    event.preventDefault();
    if (!personal) return;
    setActionError(null);
    setNotice(null);

    try {
      await api('/profile', {
        method: 'PUT',
        body: {
          ...personal,
          cpf: digitsOnly(personal.cpf),
          phoneArea: digitsOnly(personal.phoneArea),
          phoneNumber: digitsOnly(personal.phoneNumber),
        },
      });
      setEditingPersonal(false);
      setNotice('Dados cadastrais atualizados com sucesso.');
      await load();
      await refresh().catch(() => undefined);
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível atualizar seus dados.'));
    }
  }

  function openNewAddress() {
    setAddressEditor({
      id: null,
      label: '',
      type: 'ENTREGA',
      value: emptyAddressForm(),
    });
    setActionError(null);
    setNotice(null);
  }

  function openAddressEdit(addressId: string) {
    if (!profile) return;
    const address = profile.addresses.find((item) => item.id === addressId);
    if (!address) return;
    setAddressEditor({
      id: address.id,
      label: address.label,
      type: address.type,
      value: {
        residenceType: address.residenceType,
        streetType: address.streetType,
        street: address.street,
        number: address.number,
        neighborhood: address.neighborhood,
        zipCode: address.zipCode,
        city: address.city,
        state: address.state,
        country: address.country,
        notes: address.notes ?? '',
      },
    });
    setActionError(null);
    setNotice(null);
  }

  async function saveAddress(event: FormEvent) {
    event.preventDefault();
    if (!addressEditor) return;
    setActionError(null);
    setNotice(null);

    const body = {
      label: addressEditor.label.trim(),
      type: addressEditor.type,
      ...addressEditor.value,
    };

    try {
      if (addressEditor.id) {
        await api(`/profile/addresses/${addressEditor.id}`, { method: 'PUT', body });
        setNotice('Endereço atualizado com sucesso.');
      } else {
        await api('/profile/addresses', { method: 'POST', body });
        setNotice('Endereço adicionado com sucesso.');
      }
      setAddressEditor(null);
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível salvar o endereço.'));
    }
  }

  async function removeAddress(addressId: string, label: string) {
    if (!window.confirm(`Remover o endereço "${label}"?`)) return;
    setActionError(null);
    setNotice(null);
    try {
      await api(`/profile/addresses/${addressId}`, { method: 'DELETE' });
      setNotice('Endereço removido.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível remover o endereço.'));
    }
  }

  function openCardForm() {
    setCardDraft({ ...emptyCard, preferred: (profile?.cards.length ?? 0) === 0 });
    setCardFormOpen(true);
    setActionError(null);
    setNotice(null);
  }

  async function saveCard(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    try {
      await api('/profile/cards', {
        method: 'POST',
        body: {
          ...cardDraft,
          number: digitsOnly(cardDraft.number),
          label: cardDraft.label.trim() || undefined,
        },
      });
      setCardFormOpen(false);
      setCardDraft(emptyCard);
      setNotice('Cartão adicionado com sucesso.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível adicionar o cartão.'));
    }
  }

  async function setPreferredCard(cardId: string) {
    setActionError(null);
    setNotice(null);
    try {
      await api(`/profile/cards/${cardId}`, {
        method: 'PATCH',
        body: { preferred: true },
      });
      setNotice('Cartão preferido atualizado.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível atualizar o cartão.'));
    }
  }

  async function removeCard(cardId: string, label: string) {
    if (!window.confirm(`Remover o cartão "${label}"?`)) return;
    setActionError(null);
    setNotice(null);
    try {
      await api(`/profile/cards/${cardId}`, { method: 'DELETE' });
      setNotice('Cartão removido.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível remover o cartão.'));
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);

    if (passwordForm.password !== passwordForm.confirmPassword) {
      setPasswordError('A confirmação da nova senha não confere.');
      return;
    }

    setChangingPassword(true);
    try {
      await api('/profile/password', { method: 'POST', body: passwordForm });
      setPasswordForm({ currentPassword: '', password: '', confirmPassword: '' });
      setPasswordNotice('Senha alterada com sucesso.');
    } catch (err) {
      setPasswordError(
        err instanceof ApiClientError
          ? err.details?.map((detail) => detail.message).join(' ') || err.message
          : 'Não foi possível alterar a senha.',
      );
    } finally {
      setChangingPassword(false);
    }
  }

  if (loadError) return <p className="alert alert--error">{loadError}</p>;
  if (!profile) return <p className="muted">Carregando perfil…</p>;

  const { client } = profile;
  const orderedAddresses = [...profile.addresses].sort((a, b) => {
    const order: Record<AddressType, number> = { RESIDENCIAL: 0, COBRANCA: 1, ENTREGA: 2 };
    return order[a.type] - order[b.type];
  });

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Minha conta</p>
          <h1>Meu perfil</h1>
          <p className="muted">Mantenha seus dados, endereços e cartões atualizados.</p>
        </div>
        <span className="tag tag--blue">{client.code}</span>
      </div>

      {notice && (
        <p className="alert alert--success" data-testid="profile-notice">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="alert alert--error" data-testid="profile-action-error">
          {actionError}
        </p>
      )}

      <div className="profile-grid">
        <section className="panel">
          <header className="panel__header admin-panel-header">
            <div>
              <h2>Meus dados</h2>
              <p className="muted small">Somente você pode alterar estas informações.</p>
            </div>
            {!editingPersonal && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={startEditingPersonal}
                data-testid="profile-edit"
              >
                Editar dados
              </button>
            )}
          </header>

          {editingPersonal && personal ? (
            <form onSubmit={savePersonal} className="admin-form">
              <div className="form-grid">
                <label className="field field--span-2">
                  <span>Nome completo *</span>
                  <input
                    value={personal.name}
                    onChange={(event) => setPersonal({ ...personal, name: event.target.value })}
                    required
                    minLength={3}
                    data-testid="profile-name"
                  />
                </label>
                <label className="field">
                  <span>E-mail *</span>
                  <input
                    type="email"
                    value={personal.email}
                    onChange={(event) => setPersonal({ ...personal, email: event.target.value })}
                    required
                    data-testid="profile-email"
                  />
                </label>
                <label className="field">
                  <span>CPF *</span>
                  <input
                    value={personal.cpf}
                    onChange={(event) =>
                      setPersonal((current) =>
                        current ? { ...current, cpf: formatCpfInput(event.target.value) } : current,
                      )
                    }
                    required
                    inputMode="numeric"
                    maxLength={14}
                    data-testid="profile-cpf"
                  />
                </label>
                <label className="field">
                  <span>Gênero *</span>
                  <select
                    value={personal.gender}
                    onChange={(event) => setPersonal({ ...personal, gender: event.target.value })}
                    required
                    data-testid="profile-gender"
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
                    onChange={(event) => setPersonal({ ...personal, birthDate: event.target.value })}
                    required
                    data-testid="profile-birthdate"
                  />
                </label>
                <label className="field">
                  <span>Tipo de telefone *</span>
                  <select
                    value={personal.phoneType}
                    onChange={(event) => {
                      const phoneType = event.target.value;
                      setPersonal((current) =>
                        current
                          ? {
                              ...current,
                              phoneType,
                              phoneNumber: formatPhoneInput(current.phoneNumber, phoneType),
                            }
                          : current,
                      );
                    }}
                    data-testid="profile-phonetype"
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
                    onChange={(event) =>
                      setPersonal((current) =>
                        current
                          ? { ...current, phoneArea: digitsOnly(event.target.value).slice(0, 2) }
                          : current,
                      )
                    }
                    maxLength={2}
                    inputMode="numeric"
                    required
                    data-testid="profile-phonearea"
                  />
                </label>
                <label className="field">
                  <span>Telefone *</span>
                  <input
                    value={personal.phoneNumber}
                    onChange={(event) =>
                      setPersonal((current) =>
                        current
                          ? {
                              ...current,
                              phoneNumber: formatPhoneInput(event.target.value, current.phoneType),
                            }
                          : current,
                      )
                    }
                    required
                    inputMode="numeric"
                    maxLength={personal.phoneType === 'Celular' ? 10 : 9}
                    data-testid="profile-phonenumber"
                  />
                </label>
              </div>
              <div className="admin-form__actions">
                <button type="button" className="btn btn--ghost" onClick={() => setEditingPersonal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary" data-testid="profile-save">
                  Salvar alterações
                </button>
              </div>
            </form>
          ) : (
            <dl className="admin-definition-list admin-definition-list--single">
              <div>
                <dt>Nome</dt>
                <dd>{client.name}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{client.email}</dd>
              </div>
              <div>
                <dt>CPF</dt>
                <dd>{formatCpf(client.cpf)}</dd>
              </div>
              <div>
                <dt>Gênero</dt>
                <dd>{client.gender ?? '—'}</dd>
              </div>
              <div>
                <dt>Data de nascimento</dt>
                <dd>{formatDateOnly(client.birthDate)}</dd>
              </div>
              <div>
                <dt>Telefone</dt>
                <dd>
                  {formatPhone(client.phoneArea, client.phoneNumber)}
                  {client.phoneType ? ` (${client.phoneType})` : ''}
                </dd>
              </div>
              <div>
                <dt>Ranking</dt>
                <dd>{client.ranking}</dd>
              </div>
            </dl>
          )}
        </section>

        <section className="panel">
          <header className="panel__header admin-panel-header">
            <div>
              <h2>Endereços</h2>
              <p className="muted small">
                Mantenha ao menos um endereço residencial, de cobrança e de entrega.
              </p>
            </div>
            {!addressEditor && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={openNewAddress}
                data-testid="profile-address-add"
              >
                Adicionar endereço
              </button>
            )}
          </header>

          {addressEditor && (
            <form className="admin-inline-form" onSubmit={saveAddress} data-testid="profile-address-form">
              <h3>{addressEditor.id ? 'Editar endereço' : 'Novo endereço'}</h3>
              <div className="form-grid">
                <label className="field">
                  <span>Identificação *</span>
                  <input
                    value={addressEditor.label}
                    onChange={(event) =>
                      setAddressEditor({ ...addressEditor, label: event.target.value })
                    }
                    placeholder="Ex.: Casa"
                    required
                    minLength={2}
                    data-testid="profile-address-label"
                  />
                </label>
                <label className="field">
                  <span>Tipo de endereço *</span>
                  <select
                    value={addressEditor.type}
                    onChange={(event) =>
                      setAddressEditor({ ...addressEditor, type: event.target.value as AddressType })
                    }
                    data-testid="profile-address-type"
                  >
                    {ADDRESS_TYPE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <AddressFields
                  value={addressEditor.value}
                  onChange={(field, value) =>
                    setAddressEditor({
                      ...addressEditor,
                      value: { ...addressEditor.value, [field]: value },
                    })
                  }
                  onFill={(patch) =>
                    setAddressEditor((current) =>
                      current
                        ? { ...current, value: { ...current.value, ...patch } }
                        : current,
                    )
                  }
                  idPrefix="profile-address"
                />
              </div>
              <div className="admin-form__actions">
                <button type="button" className="btn btn--ghost" onClick={() => setAddressEditor(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary" data-testid="profile-address-save">
                  Salvar endereço
                </button>
              </div>
            </form>
          )}

          {orderedAddresses.length === 0 ? (
            <p className="muted">Nenhum endereço cadastrado.</p>
          ) : (
            <ul className="plain-list">
              {orderedAddresses.map((address) => (
                <li className="admin-item" key={address.id} data-testid="profile-address">
                  <div className="admin-item__body">
                    <div className="admin-item__title">
                      <strong>{address.label}</strong>
                      <span className={`tag ${ADDRESS_TYPE_TAG_CLASS[address.type]}`}>
                        {ADDRESS_TYPE_LABELS[address.type]}
                      </span>
                    </div>
                    <span className="muted small">{formatAddressLine(address)}</span>
                  </div>
                  <div className="admin-item__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => openAddressEdit(address.id)}
                      data-testid="profile-address-edit"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm btn--danger-text"
                      onClick={() => removeAddress(address.id, address.label)}
                      data-testid="profile-address-delete"
                    >
                      Remover
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <header className="panel__header admin-panel-header">
            <div>
              <h2>Cartões de crédito</h2>
              <p className="muted small">Somente bandeira, nome impresso, identificação e últimos 4 dígitos.</p>
            </div>
            {!cardFormOpen && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={openCardForm}
                data-testid="profile-card-add"
              >
                Adicionar cartão
              </button>
            )}
          </header>

          {cardFormOpen && (
            <form className="admin-inline-form" onSubmit={saveCard} data-testid="profile-card-form">
              <h3>Novo cartão</h3>
              <div className="form-grid">
                <label className="field">
                  <span>Bandeira *</span>
                  <select
                    value={cardDraft.brandId}
                    onChange={(event) => setCardDraft({ ...cardDraft, brandId: event.target.value })}
                    required
                    data-testid="profile-card-brand"
                  >
                    <option value="">Selecione…</option>
                    {profile.brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Número do cartão *</span>
                  <input
                    value={cardDraft.number}
                    onChange={(event) =>
                      setCardDraft({ ...cardDraft, number: formatCardNumberInput(event.target.value) })
                    }
                    placeholder="0000 0000 0000 0000"
                    inputMode="numeric"
                    maxLength={23}
                    required
                    data-testid="profile-card-number"
                  />
                </label>
                <label className="field">
                  <span>Nome impresso *</span>
                  <input
                    value={cardDraft.printedName}
                    onChange={(event) => setCardDraft({ ...cardDraft, printedName: event.target.value })}
                    required
                    data-testid="profile-card-printed-name"
                  />
                </label>
                <label className="field">
                  <span>Código de segurança *</span>
                  <input
                    value={cardDraft.securityCode}
                    onChange={(event) => setCardDraft({ ...cardDraft, securityCode: event.target.value })}
                    maxLength={4}
                    inputMode="numeric"
                    required
                    data-testid="profile-card-cvv"
                  />
                </label>
                <label className="field">
                  <span>Identificação</span>
                  <input
                    value={cardDraft.label}
                    onChange={(event) => setCardDraft({ ...cardDraft, label: event.target.value })}
                    placeholder="Ex.: Cartão principal"
                    data-testid="profile-card-label"
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={cardDraft.preferred}
                    onChange={(event) => setCardDraft({ ...cardDraft, preferred: event.target.checked })}
                    data-testid="profile-card-preferred"
                  />
                  Definir como preferido
                </label>
              </div>
              <div className="admin-form__actions">
                <button type="button" className="btn btn--ghost" onClick={() => setCardFormOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary" data-testid="profile-card-save">
                  Salvar cartão
                </button>
              </div>
            </form>
          )}

          {profile.cards.length === 0 ? (
            <p className="muted">Nenhum cartão cadastrado.</p>
          ) : (
            <ul className="plain-list">
              {profile.cards.map((card) => (
                <li className="admin-item" key={card.id} data-testid="profile-card">
                  <div className="admin-item__body">
                    <div className="admin-item__title">
                      <strong>
                        {card.brandName} •••• {card.last4}
                      </strong>
                      {card.preferred && <span className="tag tag--green">Preferido</span>}
                    </div>
                    <span className="muted small">
                      {card.label} · {card.printedName}
                    </span>
                  </div>
                  <div className="admin-item__actions">
                    {!card.preferred && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setPreferredCard(card.id)}
                        data-testid="profile-card-preferred-set"
                      >
                        Tornar preferido
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm btn--danger-text"
                      onClick={() => removeCard(card.id, card.label)}
                      data-testid="profile-card-delete"
                    >
                      Remover
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>Cupons disponíveis</h2>
          {profile.coupons.length === 0 ? (
            <p className="muted">Você não possui cupons disponíveis.</p>
          ) : (
            <ul className="plain-list">
              {profile.coupons.map((coupon) => (
                <li className="profile-coupon" key={coupon.id} data-testid="profile-coupon">
                  <span>
                    <strong>{coupon.code}</strong>{' '}
                    <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                      {coupon.type === 'TROCA' ? 'Troca' : 'Desconto'}
                    </span>
                  </span>
                  <strong>{couponValueLabel(coupon)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <h2>Alterar senha</h2>
          <p className="muted small" style={{ marginTop: 0 }}>
            Mínimo de 8 caracteres, com maiúscula, minúscula e símbolo.
          </p>
          <form onSubmit={changePassword} className="form-stack" style={{ marginTop: 12 }}>
            <label className="field">
              <span>Senha atual *</span>
              <input
                type="password"
                value={passwordForm.currentPassword}
                onChange={(event) =>
                  setPasswordForm({ ...passwordForm, currentPassword: event.target.value })
                }
                autoComplete="current-password"
                required
                data-testid="profile-current-password"
              />
            </label>
            <label className="field">
              <span>Nova senha *</span>
              <input
                type="password"
                value={passwordForm.password}
                onChange={(event) => setPasswordForm({ ...passwordForm, password: event.target.value })}
                autoComplete="new-password"
                required
                minLength={8}
                data-testid="profile-new-password"
              />
            </label>
            <label className="field">
              <span>Confirmar nova senha *</span>
              <input
                type="password"
                value={passwordForm.confirmPassword}
                onChange={(event) =>
                  setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })
                }
                autoComplete="new-password"
                required
                data-testid="profile-confirm-password"
              />
            </label>

            {passwordError && (
              <p className="alert alert--error" data-testid="profile-password-error">
                {passwordError}
              </p>
            )}
            {passwordNotice && (
              <p className="alert alert--success" data-testid="profile-password-success">
                {passwordNotice}
              </p>
            )}

            <button
              type="submit"
              className="btn btn--primary"
              disabled={changingPassword}
              data-testid="profile-password-submit"
            >
              {changingPassword ? 'Alterando…' : 'Alterar senha'}
            </button>
          </form>
        </section>
      </div>
    </section>
  );
}
