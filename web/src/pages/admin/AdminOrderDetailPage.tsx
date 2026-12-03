import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatBRL, formatDate } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import type { AdminOrderDetail, OrderItem } from '../../types';

const NEXT_ACTIONS: Record<string, { status: string; label: string }[]> = {
  EM_ABERTO: [{ status: 'PAGAMENTO_REALIZADO', label: 'Confirmar pagamento' }],
  PAGAMENTO_REALIZADO: [{ status: 'EM_TRANSITO', label: 'Despachar pedido' }],
  EM_TRANSITO: [{ status: 'ENTREGUE', label: 'Confirmar entrega' }],
};

function describeError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function AdminOrderDetailPage() {
  const { id = '' } = useParams();
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receivingItemId, setReceivingItemId] = useState<string | null>(null);
  const [restock, setRestock] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api<{ order: AdminOrderDetail }>(`/admin/orders/${id}`)
      .then((data) => {
        if (!cancelled) {
          setOrder(data.order);
          setLoadError(null);
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(describeError(error, 'Não foi possível carregar o pedido.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function advanceStatus(target: string) {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const data = await api<{ order: AdminOrderDetail }>(`/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: { status: target },
      });
      setOrder(data.order);
      setNotice('Status do pedido atualizado com sucesso.');
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível alterar o status do pedido.'));
    } finally {
      setBusy(false);
    }
  }

  async function updateExchange(item: OrderItem, body: Record<string, unknown>, message: string) {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const data = await api<{ order: AdminOrderDetail }>(
        `/admin/orders/${id}/items/${item.id}/exchange`,
        { method: 'PATCH', body },
      );
      setOrder(data.order);
      setNotice(message);
      setReceivingItemId(null);
    } catch (error) {
      setActionError(describeError(error, 'Não foi possível atualizar a troca.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmReceipt(item: OrderItem) {
    const units =
      item.exchangeQuantity && item.exchangeQuantity > 0 ? item.exchangeQuantity : item.quantity;
    const couponCents = item.unitPriceCents * units;
    await updateExchange(
      item,
      { status: 'ITEM_RECEBIDO', restock },
      `Recebimento confirmado${restock ? ' e itens devolvidos ao estoque' : ''}. Cupom de troca de ${formatBRL(couponCents)} gerado para o cliente.`,
    );
  }

  if (loading) return <p className="muted">Carregando pedido…</p>;
  if (loadError) return <p className="alert alert--error">{loadError}</p>;
  if (!order) return <p className="alert alert--error">Pedido não encontrado.</p>;

  const nextActions = NEXT_ACTIONS[order.status] ?? [];

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração · Pedidos</p>
          <h1 data-testid="admin-order-detail-number">{order.number}</h1>
          <p className="muted">
            Cliente:{' '}
            <Link to={`/admin/clientes/${order.client.id}`}>
              {order.client.name} ({order.client.code})
            </Link>{' '}
            · Realizado em {formatDate(order.createdAt)}
          </p>
        </div>
        <div className="admin-heading-actions">
          <Link to="/admin/pedidos" className="btn btn--ghost">
            Voltar à lista
          </Link>
          <StatusBadge status={order.status} />
        </div>
      </div>

      {notice && (
        <p className="alert alert--success" data-testid="admin-order-notice">
          {notice}
        </p>
      )}
      {actionError && (
        <p className="alert alert--error" data-testid="admin-order-error">
          {actionError}
        </p>
      )}

      <section className="panel admin-section">
        <header className="panel__header admin-panel-header">
          <div>
            <h2>Status do pedido</h2>
            <p className="muted small">
              O fluxo segue EM ABERTO → PAGAMENTO REALIZADO → EM TRÂNSITO → ENTREGUE.
            </p>
          </div>
        </header>
        <div className="admin-order-status-actions">
          <StatusBadge status={order.status} />
          {nextActions.length === 0 ? (
            <p className="muted small">
              {order.status === 'ENTREGUE'
                ? 'Pedido entregue. As trocas são tratadas item a item abaixo.'
                : 'Nenhuma transição disponível para este status.'}
            </p>
          ) : (
            nextActions.map((action) => (
              <button
                key={action.status}
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => advanceStatus(action.status)}
                disabled={busy}
                data-testid="admin-order-advance"
              >
                {action.label}
              </button>
            ))
          )}
        </div>
      </section>

      <section className="panel admin-section">
        <header className="panel__header">
          <div>
            <h2>Itens e trocas</h2>
            <p className="muted small">
              Trocas são solicitadas pelo cliente após a entrega e analisadas item a item.
            </p>
          </div>
        </header>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Qtd.</th>
                <th>Total</th>
                <th>Troca</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} data-testid="admin-order-item">
                  <td>
                    <strong>{item.title}</strong>
                    <span className="muted small"> · {item.platformName}</span>
                    {item.exchangeReason && (
                      <span className="muted small"> · Motivo: {item.exchangeReason}</span>
                    )}
                  </td>
                  <td>{item.quantity}</td>
                  <td>{formatBRL(item.totalCents)}</td>
                  <td>
                    <StatusBadge status={item.exchangeStatus} testId="exchange-status" />
                    {item.exchangeQuantity && item.exchangeQuantity > 0 && (
                      <span className="muted small">
                        {' '}
                        · {item.exchangeQuantity} de {item.quantity} unidade(s)
                      </span>
                    )}
                    {item.exchangeRequestedAt && (
                      <span className="muted small">
                        {' '}
                        em {formatDate(item.exchangeRequestedAt)}
                      </span>
                    )}
                    {item.exchangeRestocked && <span className="tag tag--green"> Estoque reposto</span>}
                  </td>
                  <td className="admin-table__actions admin-exchange-actions">
                    {item.exchangeStatus === 'TROCA_SOLICITADA' && (
                      <>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() =>
                            updateExchange(
                              item,
                              { status: 'TROCA_AUTORIZADA' },
                              'Troca autorizada. O cliente já pode enviar o item.',
                            )
                          }
                          disabled={busy}
                          data-testid="admin-exchange-authorize"
                        >
                          Autorizar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() =>
                            updateExchange(item, { status: 'TROCA_NEGADA' }, 'Troca negada.')
                          }
                          disabled={busy}
                          data-testid="admin-exchange-deny"
                        >
                          Negar
                        </button>
                      </>
                    )}

                    {item.exchangeStatus === 'TROCA_AUTORIZADA' && (
                      <span className="muted small">Aguardando envio pelo cliente.</span>
                    )}

                    {item.exchangeStatus === 'ITEM_ENVIADO' &&
                      (receivingItemId === item.id ? (
                        <div className="admin-exchange-receive">
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={restock}
                              onChange={(event) => setRestock(event.target.checked)}
                              data-testid="admin-exchange-restock"
                            />
                            <span>
                              Devolver{' '}
                              {item.exchangeQuantity && item.exchangeQuantity > 0
                                ? item.exchangeQuantity
                                : item.quantity}{' '}
                              unidade(s) ao estoque
                            </span>
                          </label>
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => confirmReceipt(item)}
                            disabled={busy}
                            data-testid="admin-exchange-confirm-receipt"
                          >
                            Confirmar recebimento
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setReceivingItemId(null)}
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => {
                            setReceivingItemId(item.id);
                            setRestock(true);
                          }}
                          disabled={busy}
                          data-testid="admin-exchange-receive"
                        >
                          Confirmar recebimento
                        </button>
                      ))}

                    {item.exchangeStatus === 'ITEM_RECEBIDO' && (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() =>
                          updateExchange(item, { status: 'TROCA_PROCESSADA' }, 'Troca processada.')
                        }
                        disabled={busy}
                        data-testid="admin-exchange-process"
                      >
                        Processar troca
                      </button>
                    )}

                    {item.exchangeStatus === 'NENHUMA' && (
                      <span className="muted small">
                        {order.status === 'ENTREGUE'
                          ? 'O cliente pode solicitar troca.'
                          : 'Disponível após a entrega.'}
                      </span>
                    )}

                    {(item.exchangeStatus === 'TROCA_NEGADA' ||
                      item.exchangeStatus === 'TROCA_PROCESSADA') && (
                      <span className="muted small">Troca encerrada.</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="order-detail-layout">
        <div className="checkout-column">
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
                    <span>{coupon.code}</span>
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
            <strong>{formatBRL(order.totalCents)}</strong>
          </div>
        </aside>
      </div>
    </section>
  );
}
