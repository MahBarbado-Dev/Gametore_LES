import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, ApiClientError, formatBRL, formatDate, toCents } from '../../api';
import {
  ADDRESS_TYPE_LABELS,
  ADDRESS_TYPE_TAG_CLASS,
  digitsOnly,
  formatAddressLine,
  formatCpf,
  formatDateOnly,
  formatPhone,
} from '../../adminUtils';
import { StatusBadge } from '../../components/StatusBadge';
import { couponValueLabel } from '../../coupons';
import type { AddressType, AdminClientDetail } from '../../types';

function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.details && error.details.length > 0) {
      return `${error.message} ${error.details.map((detail) => detail.message).join(' ')}`;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

type ClientAddress = AdminClientDetail['addresses'][number];

const ADDRESS_TYPE_ORDER: Record<AddressType, number> = {
  RESIDENCIAL: 0,
  COBRANCA: 1,
  ENTREGA: 2,
};

// Endereços idênticos cadastrados para tipos diferentes (ex.: "usar o mesmo
// endereço" na criação) são exibidos uma única vez, com todas as marcações.
function addressSignature(address: ClientAddress): string {
  return [
    address.residenceType,
    address.streetType,
    address.street,
    address.number,
    address.neighborhood,
    address.zipCode,
    address.city,
    address.state,
    address.country,
    address.notes ?? '',
  ]
    .map((value) => value.trim().toLowerCase())
    .join('|');
}

function groupAddresses(addresses: ClientAddress[]) {
  const sorted = [...addresses].sort((a, b) => ADDRESS_TYPE_ORDER[a.type] - ADDRESS_TYPE_ORDER[b.type]);
  const groups = new Map<
    string,
    { address: ClientAddress; types: AddressType[]; label: string }
  >();
  for (const address of sorted) {
    const key = addressSignature(address);
    const customLabel =
      address.label.trim().toLowerCase() !== ADDRESS_TYPE_LABELS[address.type].toLowerCase()
        ? address.label
        : '';
    const existing = groups.get(key);
    if (existing) {
      if (!existing.types.includes(address.type)) existing.types.push(address.type);
      if (!existing.label && customLabel) existing.label = customLabel;
    } else {
      groups.set(key, { address, types: [address.type], label: customLabel });
    }
  }
  return [...groups.values()];
}

export function AdminClientDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const createdState = location.state as { created?: boolean; code?: string } | null;

  const [client, setClient] = useState<AdminClientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    createdState?.created ? `Cliente ${createdState.code ?? ''} cadastrado com sucesso.` : null,
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const [showInactivate, setShowInactivate] = useState(false);
  const [reason, setReason] = useState('');

  const [showCouponForm, setShowCouponForm] = useState(false);
  const [couponType, setCouponType] = useState<'TROCA' | 'DESCONTO'>('TROCA');
  const [couponValueType, setCouponValueType] = useState<'VALOR' | 'PORCENTAGEM'>('VALOR');
  const [couponValue, setCouponValue] = useState('');
  const [couponPercent, setCouponPercent] = useState('');
  const [couponSubmitting, setCouponSubmitting] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ client: AdminClientDetail }>(`/admin/clients/${id}`);
      setClient(data.client);
      setLoadError(null);
    } catch (error) {
      setLoadError(describeError(error, 'Não foi possível carregar o cliente.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function inactivateClient(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/inactivate`, {
        method: 'PATCH',
        body: reason.trim() ? { reason: reason.trim() } : {},
      });
      setShowInactivate(false);
      setReason('');
      setNotice('Cliente inativado. O acesso ao sistema está bloqueado e o histórico foi preservado.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível inativar o cliente.'));
    }
  }

  async function reactivateClient() {
    setActionError(null);
    setNotice(null);
    try {
      await api(`/admin/clients/${id}/reactivate`, { method: 'PATCH' });
      setNotice('Cliente reativado. O acesso ao sistema foi restabelecido.');
      await load();
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível reativar o cliente.'));
    }
  }

  async function issueCoupon(event: FormEvent) {
    event.preventDefault();
    setCouponError(null);
    setNotice(null);

    let body: Record<string, unknown>;
    if (couponValueType === 'PORCENTAGEM') {
      const percent = Number(digitsOnly(couponPercent).slice(0, 3));
      if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
        setCouponError('Informe o percentual de desconto entre 1% e 100%.');
        return;
      }
      body = { type: 'DESCONTO', valueType: 'PORCENTAGEM', percent };
    } else {
      const valueCents = toCents(couponValue);
      if (!Number.isFinite(valueCents) || valueCents <= 0) {
        setCouponError('Informe o valor do cupom em reais (ex.: 50,00).');
        return;
      }
      body = { type: couponType, valueType: 'VALOR', valueCents };
    }

    setCouponSubmitting(true);
    try {
      const data = await api<{ coupon: { code: string; valueType: string; percent: number | null; valueCents: number } }>(
        `/admin/clients/${id}/coupons`,
        { method: 'POST', body },
      );
      setShowCouponForm(false);
      setCouponValue('');
      setCouponPercent('');
      setNotice(`Cupom ${data.coupon.code} emitido com sucesso (${couponValueLabel(data.coupon)}).`);
      await load();
    } catch (error) {
      setCouponError(describeError(error, 'Não foi possível emitir o cupom.'));
    } finally {
      setCouponSubmitting(false);
    }
  }

  if (loading) return <p className="muted">Carregando cliente…</p>;
  if (loadError) return <p className="alert alert--error">{loadError}</p>;
  if (!client) return <p className="alert alert--error">Cliente não encontrado.</p>;

  const groupedAddresses = groupAddresses(client.addresses);

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração · Clientes</p>
          <h1 data-testid="client-detail-name">
            {client.name}{' '}
            <span className={`tag ${client.active ? 'tag--green' : 'tag--red'}`}>
              {client.active ? 'Ativo' : 'Inativo'}
            </span>
          </h1>
          <p className="muted">
            {client.code} · Cadastrado em {formatDate(client.createdAt)}
          </p>
        </div>
        <div className="admin-heading-actions">
          <Link to="/admin/clientes" className="btn btn--ghost">
            Voltar à lista
          </Link>
          {client.active ? (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setShowInactivate((current) => !current);
                setActionError(null);
              }}
              data-testid="client-inactivate"
            >
              Inativar cliente
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--primary"
              onClick={reactivateClient}
              data-testid="client-reactivate"
            >
              Reativar cliente
            </button>
          )}
        </div>
      </div>

      {notice && (
        <p className="alert alert--success" data-testid="client-notice">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="alert alert--error" data-testid="client-action-error">
          {actionError}
        </p>
      )}

      {!client.active && (
        <p className="alert alert--warning" data-testid="client-inactive-alert">
          Cliente inativo desde {formatDate(client.inactivatedAt ?? client.createdAt)}.
          {client.inactivatedReason ? ` Motivo: ${client.inactivatedReason}` : ' Nenhum motivo informado.'} O
          histórico de pedidos foi preservado.
        </p>
      )}

      {showInactivate && client.active && (
        <form className="panel admin-inline-form" onSubmit={inactivateClient} data-testid="client-inactivate-form">
          <h2>Inativar cliente</h2>
          <p className="muted small">
            A inativação bloqueia o login e preserva todo o histórico. Não existe exclusão de
            clientes; use a inativação para encerrar o acesso.
          </p>
          <label className="field">
            <span>Motivo (opcional)</span>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={200}
              placeholder="Ex.: solicitação do cliente"
              data-testid="client-inactivate-reason"
            />
          </label>
          <div className="admin-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setShowInactivate(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--danger" data-testid="client-inactivate-confirm">
              Confirmar inativação
            </button>
          </div>
        </form>
      )}

      <div className="admin-stats">
        <div className="admin-stat">
          <span className="muted small">Pedidos</span>
          <strong>{client.stats.orderCount}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Total gasto</span>
          <strong>{formatBRL(client.stats.totalSpentCents)}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Cupons disponíveis</span>
          <strong>{client.stats.availableCoupons}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Ranking</span>
          <strong>{client.ranking}</strong>
        </div>
      </div>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Dados pessoais</h2>
            <p className="muted small">
              Consulta administrativa. Alterações de dados, endereços e cartões são feitas pelo
              próprio cliente em “Meu perfil”.
            </p>
          </div>
        </header>
        <dl className="admin-definition-list">
          <div>
            <dt>Código</dt>
            <dd>{client.code}</dd>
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
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Endereços</h2>
            <p className="muted small">
              Endereços cadastrados. Quando o mesmo endereço é usado para mais de um tipo, ele
              aparece uma única vez com as marcações correspondentes.
            </p>
          </div>
        </header>

        {groupedAddresses.length === 0 ? (
          <p className="muted">Nenhum endereço cadastrado.</p>
        ) : (
          <ul className="plain-list">
            {groupedAddresses.map(({ address, types, label }) => (
              <li className="admin-item" key={address.id} data-testid="admin-address">
                <div className="admin-item__body">
                  <div className="admin-item__title">
                    {label && <strong>{label}</strong>}
                    {types.map((type) => (
                      <span key={type} className={`tag ${ADDRESS_TYPE_TAG_CLASS[type]}`}>
                        {ADDRESS_TYPE_LABELS[type]}
                      </span>
                    ))}
                  </div>
                  <span className="muted small">{formatAddressLine(address)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Cartões de crédito</h2>
            <p className="muted small">Somente bandeira, nome impresso, identificação e últimos 4 dígitos.</p>
          </div>
        </header>

        {client.cards.length === 0 ? (
          <p className="muted">Nenhum cartão cadastrado.</p>
        ) : (
          <ul className="plain-list">
            {client.cards.map((card) => (
              <li className="admin-item" key={card.id} data-testid="admin-card">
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
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Histórico de compras</h2>
            <p className="muted small">Pedidos vinculados ao cliente, preservados na inativação.</p>
          </div>
        </header>
        {client.orders.length === 0 ? (
          <p className="muted">Nenhum pedido realizado.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Data</th>
                  <th>Itens</th>
                  <th>Situação</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {client.orders.map((order) => (
                  <tr key={order.id} data-testid="admin-order">
                    <td>
                      <strong>{order.number}</strong>
                    </td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td>
                      <span className="muted small">
                        {order.itemCount} item(ns) · {order.titles.join(', ')}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td>{formatBRL(order.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Cupons</h2>
            <p className="muted small">Cupons de troca e promoções geradas para o cliente.</p>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setShowCouponForm((current) => !current);
              setCouponError(null);
            }}
            data-testid="coupon-add"
          >
            {showCouponForm ? 'Cancelar' : 'Adicionar cupom'}
          </button>
        </header>

        {showCouponForm && (
          <form className="admin-inline-form" onSubmit={issueCoupon} data-testid="coupon-form">
            <div className="form-grid">
              <label className="field">
                <span>Tipo de cupom *</span>
                <select
                  value={couponType}
                  onChange={(event) => {
                    const type = event.target.value as 'TROCA' | 'DESCONTO';
                    setCouponType(type);
                    if (type === 'TROCA') setCouponValueType('VALOR');
                  }}
                  data-testid="coupon-type"
                >
                  <option value="TROCA">Cupom de troca</option>
                  <option value="DESCONTO">Cupom de desconto</option>
                </select>
              </label>

              {couponType === 'DESCONTO' && (
                <label className="field">
                  <span>Forma do desconto *</span>
                  <select
                    value={couponValueType}
                    onChange={(event) => setCouponValueType(event.target.value as 'VALOR' | 'PORCENTAGEM')}
                    data-testid="coupon-value-type"
                  >
                    <option value="VALOR">Valor em reais (R$)</option>
                    <option value="PORCENTAGEM">Percentual (%)</option>
                  </select>
                </label>
              )}

              {couponValueType === 'PORCENTAGEM' ? (
                <label className="field">
                  <span>Percentual de desconto *</span>
                  <input
                    value={couponPercent}
                    onChange={(event) => setCouponPercent(digitsOnly(event.target.value).slice(0, 3))}
                    inputMode="numeric"
                    placeholder="Ex.: 15"
                    maxLength={3}
                    data-testid="coupon-percent"
                  />
                </label>
              ) : (
                <label className="field">
                  <span>Valor do cupom (R$) *</span>
                  <input
                    value={couponValue}
                    onChange={(event) => setCouponValue(event.target.value)}
                    inputMode="decimal"
                    placeholder="Ex.: 50,00"
                    data-testid="coupon-value"
                  />
                </label>
              )}
            </div>
            <p className="muted small">
              {couponType === 'TROCA'
                ? 'O cupom de troca é vinculado ao cliente e pode ser usado como crédito nas próximas compras.'
                : 'O cupom de desconto fica disponível no perfil do cliente. Um cupom promocional por compra (RN0033).'}
            </p>
            {couponError && (
              <p className="alert alert--error" role="alert" data-testid="coupon-form-error">
                {couponError}
              </p>
            )}
            <div className="admin-form__actions">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setShowCouponForm(false);
                  setCouponError(null);
                }}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn--primary" disabled={couponSubmitting} data-testid="coupon-submit">
                {couponSubmitting ? 'Emitindo…' : 'Emitir cupom'}
              </button>
            </div>
          </form>
        )}

        {client.coupons.length === 0 ? (
          <p className="muted">Nenhum cupom vinculado.</p>
        ) : (
          <ul className="plain-list">
            {client.coupons.map((coupon) => (
              <li className="admin-item" key={coupon.id} data-testid="admin-coupon">
                <div className="admin-item__body">
                  <div className="admin-item__title">
                    <strong>{coupon.code}</strong>
                    <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                      {coupon.type === 'TROCA' ? 'Troca' : 'Desconto'}
                    </span>
                    <span className={`tag ${coupon.status === 'DISPONIVEL' ? 'tag--green' : 'tag--red'}`}>
                      {coupon.status}
                    </span>
                  </div>
                  <span className="muted small">
                    {couponValueLabel(coupon)} · emitido em {formatDate(coupon.createdAt)}
                    {coupon.expiresAt ? ` · expira em ${formatDateOnly(coupon.expiresAt)}` : ''}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
