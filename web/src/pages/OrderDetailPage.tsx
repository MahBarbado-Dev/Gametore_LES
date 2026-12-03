import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, formatBRL, formatDate } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import type { Order } from '../types';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [requestingItemId, setRequestingItemId] = useState<string | null>(null);
  const [exchangeQuantity, setExchangeQuantity] = useState(1);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const created = searchParams.get('created') === '1';

  useEffect(() => {
    api<{ order: Order }>(`/orders/${id}`)
      .then((data) => setOrder(data.order))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar pedido.'));
  }, [id]);

  async function requestExchange(itemId: string) {
    if (!order) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const data = await api<{ order: Order }>(`/orders/${order.id}/items/${itemId}/exchange`, {
        method: 'POST',
        body: { reason, quantity: exchangeQuantity },
      });
      setOrder(data.order);
      setRequestingItemId(null);
      setExchangeQuantity(1);
      setReason('');
      setNotice('Troca solicitada. A loja analisará o pedido.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível solicitar a troca.');
    } finally {
      setBusy(false);
    }
  }

  async function markAsSent(itemId: string) {
    if (!order) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const data = await api<{ order: Order }>(`/orders/${order.id}/items/${itemId}/exchange`, {
        method: 'PATCH',
        body: { status: 'ITEM_ENVIADO' },
      });
      setOrder(data.order);
      setNotice('Item marcado como enviado. A loja confirmará o recebimento.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível atualizar a troca.');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="empty-state">
        <h2>Pedido não encontrado</h2>
        <p className="muted">{error}</p>
        <Link to="/orders" className="btn btn--ghost">
          Voltar aos pedidos
        </Link>
      </div>
    );
  }

  if (!order) return <p className="muted">Carregando pedido…</p>;

  return (
    <section>
      {created && (
        <p className="alert alert--success" data-testid="order-success">
          Pedido realizado com sucesso! Guarde o número {order.number}.
        </p>
      )}

      <div className="page-heading">
        <div>
          <p className="eyebrow">Pedido</p>
          <h1 data-testid="order-number">{order.number}</h1>
          <p className="muted">Realizado em {formatDate(order.createdAt)}</p>
        </div>
        <div className="order-heading-actions">
          <StatusBadge status={order.status} />
          <Link to="/orders" className="btn btn--ghost">
            Meus pedidos
          </Link>
        </div>
      </div>

      {order.generatedCoupon && (
        <div className="alert alert--success" data-testid="exchange-coupon">
          Cupom de troca gerado: <strong>{order.generatedCoupon.code}</strong> no valor de{' '}
          <strong>{formatBRL(order.generatedCoupon.valueCents)}</strong>. Ele já está disponível no seu perfil.
        </div>
      )}

      {notice && (
        <p className="alert alert--success" data-testid="order-action-notice">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="alert alert--error" data-testid="order-action-error">
          {actionError}
        </p>
      )}

      <div className="order-detail-layout">
        <div className="checkout-column">
          <section className="panel">
            <h2>Itens</h2>
            <div className="order-items">
              {order.items.map((item) => (
                <div className="order-item-block" key={item.id} data-testid="order-item">
                  <div className="order-item">
                    <div>
                      <strong>{item.title}</strong>
                      <span className="muted small">
                        {item.platformName} · {formatBRL(item.unitPriceCents)} por unidade
                      </span>
                      {item.exchangeStatus !== 'NENHUMA' && (
                        <span className="muted small">
                          Troca:{' '}
                          {item.exchangeQuantity && item.exchangeQuantity > 0
                            ? `${item.exchangeQuantity} de ${item.quantity} unidade(s) · `
                            : ''}
                          <StatusBadge status={item.exchangeStatus} testId="exchange-status" />
                        </span>
                      )}
                      {item.exchangeReason && (
                        <span className="muted small">Motivo: {item.exchangeReason}</span>
                      )}
                      {item.exchangeRestocked && (
                        <span className="muted small">Itens devolvidos ao estoque pela loja.</span>
                      )}
                      {['ITEM_RECEBIDO', 'TROCA_PROCESSADA'].includes(item.exchangeStatus) && (
                        <span className="muted small" data-testid="exchange-coupon-hint">
                          Cupom de troca de{' '}
                          {formatBRL(
                            item.unitPriceCents *
                              (item.exchangeQuantity && item.exchangeQuantity > 0
                                ? item.exchangeQuantity
                                : item.quantity),
                          )}{' '}
                          disponível na área de cupons do seu perfil.
                        </span>
                      )}
                    </div>
                    <span>{item.quantity}×</span>
                    <strong>{formatBRL(item.totalCents)}</strong>
                  </div>

                  {item.exchangeStatus === 'NENHUMA' && order.status === 'ENTREGUE' && (
                    <div className="order-item-exchange">
                      {requestingItemId === item.id ? (
                        <div className="order-item-exchange__form">
                          {item.quantity > 1 && (
                            <label className="field">
                              <span>Quantas unidades deseja trocar?</span>
                              <select
                                value={exchangeQuantity}
                                onChange={(event) => setExchangeQuantity(Number(event.target.value))}
                                data-testid="exchange-quantity"
                              >
                                {Array.from({ length: item.quantity }, (_, index) => index + 1).map(
                                  (value) => (
                                    <option key={value} value={value}>
                                      {value} de {item.quantity} unidade{value > 1 ? 's' : ''}
                                    </option>
                                  ),
                                )}
                              </select>
                            </label>
                          )}
                          <label className="field">
                            <span>Motivo da troca (opcional)</span>
                            <textarea
                              value={reason}
                              onChange={(event) => setReason(event.target.value)}
                              maxLength={300}
                              rows={2}
                              placeholder="Descreva o problema com o item"
                              data-testid="exchange-reason"
                            />
                          </label>
                          <div className="admin-form__actions">
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => {
                                setRequestingItemId(null);
                                setExchangeQuantity(1);
                                setReason('');
                              }}
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => requestExchange(item.id)}
                              disabled={busy}
                              data-testid="exchange-request-confirm"
                            >
                              {exchangeQuantity > 1
                                ? `Solicitar troca de ${exchangeQuantity} unidades`
                                : 'Confirmar solicitação'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => {
                            setRequestingItemId(item.id);
                            setExchangeQuantity(1);
                            setReason('');
                          }}
                          disabled={busy || requestingItemId !== null}
                          data-testid="exchange-request"
                        >
                          Solicitar troca
                        </button>
                      )}
                    </div>
                  )}

                  {item.exchangeStatus === 'TROCA_SOLICITADA' && (
                    <p className="muted small order-item-exchange">
                      Aguardando análise da loja.
                    </p>
                  )}
                  {item.exchangeStatus === 'TROCA_AUTORIZADA' && (
                    <div className="order-item-exchange">
                      <p className="muted small">
                        Troca autorizada. Envie o item e marque abaixo após a postagem.
                      </p>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => markAsSent(item.id)}
                        disabled={busy}
                        data-testid="exchange-send"
                      >
                        Marcar item como enviado
                      </button>
                    </div>
                  )}
                  {item.exchangeStatus === 'ITEM_ENVIADO' && (
                    <p className="muted small order-item-exchange">
                      Item enviado. Aguardando confirmação de recebimento pela loja.
                    </p>
                  )}
                  {item.exchangeStatus === 'ITEM_RECEBIDO' && (
                    <p className="muted small order-item-exchange">
                      Item recebido pela loja. Aguardando processamento da troca.
                    </p>
                  )}
                  {item.exchangeStatus === 'TROCA_PROCESSADA' && (
                    <p className="muted small order-item-exchange">Troca processada.</p>
                  )}
                  {item.exchangeStatus === 'TROCA_NEGADA' && (
                    <p className="muted small order-item-exchange">Troca negada pela loja.</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2>Entrega</h2>
            <p>
              {order.address.streetType} {order.address.street}, {order.address.number}
              <br />
              {order.address.neighborhood} — {order.address.city}/{order.address.state}
              <br />
              CEP {order.address.zipCode} — {order.address.country}
            </p>
            {order.address.notes && <p className="muted small">Observações: {order.address.notes}</p>}
          </section>

          <section className="panel">
            <h2>Pagamento</h2>
            {order.coupons.length > 0 && (
              <div className="payment-block">
                <h3>Cupons utilizados</h3>
                {order.coupons.map((coupon) => (
                  <div className="summary-row" key={coupon.id}>
                    <span>
                      {coupon.code}{' '}
                      <span className={`tag ${coupon.type === 'TROCA' ? 'tag--green' : 'tag--blue'}`}>
                        {coupon.type === 'TROCA' ? 'Troca' : 'Promocional'}
                      </span>
                    </span>
                    <span>− {formatBRL(coupon.valueCents)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="payment-block">
              <h3>Cartões</h3>
              {order.cardPayments.length === 0 ? (
                <p className="muted">Compra paga integralmente com cupons.</p>
              ) : (
                order.cardPayments.map((card) => (
                  <div className="summary-row" key={card.id}>
                    <span>
                      {card.brandName} •••• {card.last4}
                    </span>
                    <strong>{formatBRL(card.amountCents)}</strong>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <aside className="summary-card">
          <h2>Resumo</h2>
          <div className="summary-row">
            <span>Subtotal</span>
            <span>{formatBRL(order.subtotalCents)}</span>
          </div>
          <div className="summary-row">
            <span>Frete</span>
            <span>{formatBRL(order.shippingCents)}</span>
          </div>
          <div className="summary-row">
            <span>Cupons</span>
            <span>− {formatBRL(order.couponAppliedCents)}</span>
          </div>
          <div className="summary-row summary-row--total">
            <span>Total</span>
            <strong data-testid="order-total">
              {formatBRL(order.totalCents - order.couponAppliedCents)}
            </strong>
          </div>
          <div className="summary-row">
            <span>Status</span>
            <StatusBadge status={order.status} />
          </div>
          <p className="muted small">
            O status é atualizado pela loja após a confirmação do pagamento, o despacho e a entrega.
            Após a entrega, você pode solicitar a troca de um item nesta página.
          </p>
        </aside>
      </div>
    </section>
  );
}
