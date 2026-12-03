import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, formatBRL, formatDate } from '../../api';
import { SearchIcon } from '../../components/Icons';
import { StatusBadge } from '../../components/StatusBadge';
import type { AdminExchangeOrder, AdminOrderSummary } from '../../types';

type Tab = 'pedidos' | 'trocas';

const ORDER_STATUS_OPTIONS = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'EM_ABERTO', label: 'Em aberto' },
  { value: 'PAGAMENTO_REALIZADO', label: 'Pagamento realizado' },
  { value: 'EM_TRANSITO', label: 'Em trânsito' },
  { value: 'ENTREGUE', label: 'Entregue' },
  { value: 'CANCELADO', label: 'Cancelado' },
];

const EXCHANGE_STATUS_OPTIONS = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'TROCA_SOLICITADA', label: 'Troca solicitada' },
  { value: 'TROCA_AUTORIZADA', label: 'Troca autorizada' },
  { value: 'TROCA_NEGADA', label: 'Troca negada' },
  { value: 'ITEM_ENVIADO', label: 'Item enviado' },
  { value: 'ITEM_RECEBIDO', label: 'Item recebido' },
  { value: 'TROCA_PROCESSADA', label: 'Troca processada' },
];

const PAGE_SIZE = 10;

function describeError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get('aba') === 'trocas' ? 'trocas' : 'pedidos';

  const [orders, setOrders] = useState<AdminOrderSummary[]>([]);
  const [exchanges, setExchanges] = useState<AdminExchangeOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [orderStatus, setOrderStatus] = useState('TODOS');
  const [exchangeStatus, setExchangeStatus] = useState('TODOS');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [tab, q, orderStatus, exchangeStatus]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ q, page: String(page), pageSize: String(PAGE_SIZE) });
        const request =
          tab === 'pedidos'
            ? (() => {
                params.set('status', orderStatus);
                return api<{ orders: AdminOrderSummary[]; total: number }>(
                  `/admin/orders?${params.toString()}`,
                ).then((data) => {
                  if (!cancelled) setOrders(data.orders);
                  return data.total;
                });
              })()
            : (() => {
                params.set('status', exchangeStatus);
                return api<{ exchanges: AdminExchangeOrder[]; total: number }>(
                  `/admin/orders/exchanges?${params.toString()}`,
                ).then((data) => {
                  if (!cancelled) setExchanges(data.exchanges);
                  return data.total;
                });
              })();

        request
          .then((count) => {
            if (!cancelled) setTotal(count);
          })
          .catch((err) => {
            if (!cancelled) setError(describeError(err, 'Não foi possível carregar os pedidos.'));
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      q ? 250 : 0,
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tab, page, q, orderStatus, exchangeStatus]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function selectTab(next: Tab) {
    setSearchParams(next === 'pedidos' ? {} : { aba: 'trocas' });
    setQ('');
    setOrderStatus('TODOS');
    setExchangeStatus('TODOS');
    setPage(1);
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração</p>
          <h1>Pedidos</h1>
          <p className="muted">
            Consulte os pedidos, avance o status da entrega e gerencie as trocas solicitadas.
          </p>
        </div>
      </div>

      <div className="admin-tabs">
        <button
          type="button"
          className={`btn btn--sm ${tab === 'pedidos' ? 'btn--primary' : 'btn--ghost'}`}
          onClick={() => selectTab('pedidos')}
          data-testid="admin-orders-tab"
        >
          Pedidos
        </button>
        <button
          type="button"
          className={`btn btn--sm ${tab === 'trocas' ? 'btn--primary' : 'btn--ghost'}`}
          onClick={() => selectTab('trocas')}
          data-testid="admin-exchanges-tab"
        >
          Trocas
        </button>
      </div>

      <section className="panel">
        <div className="admin-filters">
          <div className="search-box">
            <SearchIcon size={17} />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder={
                tab === 'pedidos'
                  ? 'Buscar por número do pedido, cliente, código ou e-mail'
                  : 'Buscar trocas por número do pedido, cliente, código ou e-mail'
              }
              aria-label={tab === 'pedidos' ? 'Buscar pedidos' : 'Buscar trocas'}
              data-testid="admin-order-search"
            />
          </div>

          {tab === 'pedidos' ? (
            <label className="field field--compact">
              <span>Status</span>
              <select
                value={orderStatus}
                onChange={(event) => setOrderStatus(event.target.value)}
                data-testid="admin-order-status-filter"
              >
                {ORDER_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="field field--compact">
              <span>Status da troca</span>
              <select
                value={exchangeStatus}
                onChange={(event) => setExchangeStatus(event.target.value)}
                data-testid="admin-exchange-status-filter"
              >
                {EXCHANGE_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <p className="muted small admin-results" data-testid="admin-orders-count">
          {loading
            ? 'Carregando…'
            : `${total} ${tab === 'pedidos' ? 'pedido(s)' : 'pedido(s) com troca'} encontrado(s)`}
        </p>

        {error && <p className="alert alert--error">{error}</p>}

        {!loading && !error && tab === 'pedidos' && orders.length === 0 && (
          <div className="empty-state" data-testid="admin-orders-empty">
            <h2>Nenhum pedido encontrado</h2>
            <p className="muted">Ajuste a busca ou o filtro de status.</p>
          </div>
        )}

        {!loading && !error && tab === 'trocas' && exchanges.length === 0 && (
          <div className="empty-state" data-testid="admin-exchanges-empty">
            <h2>Nenhuma troca encontrada</h2>
            <p className="muted">Ajuste a busca ou o filtro de status da troca.</p>
          </div>
        )}

        {tab === 'pedidos' && orders.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Data</th>
                  <th>Itens</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} data-testid="admin-order-row">
                    <td>
                      <strong>{order.number}</strong>
                      {order.exchangeCount > 0 && (
                        <span className="tag tag--amber"> {order.exchangeCount} troca(s)</span>
                      )}
                    </td>
                    <td>
                      <span className="muted small">
                        {order.client.name} · {order.client.code}
                      </span>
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
                    <td className="admin-table__actions">
                      <Link
                        to={`/admin/pedidos/${order.id}`}
                        className="btn btn--ghost btn--sm"
                        data-testid="admin-order-open"
                      >
                        Detalhes
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'trocas' && exchanges.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Item</th>
                  <th>Solicitada em</th>
                  <th>Status da troca</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {exchanges.flatMap((exchange) =>
                  exchange.items.map((item) => (
                    <tr key={item.id} data-testid="admin-exchange-row">
                      <td>
                        <strong>{exchange.number}</strong>
                        <span className="muted small"> · {formatDate(exchange.createdAt)}</span>
                      </td>
                      <td>
                        <span className="muted small">
                          {exchange.client.name} · {exchange.client.code}
                        </span>
                      </td>
                      <td>
                        {item.title}{' '}
                        <span className="muted small">
                          (
                          {item.exchangeQuantity && item.exchangeQuantity > 0
                            ? `troca de ${item.exchangeQuantity} de ${item.quantity}`
                            : `${item.quantity}×`}
                          )
                        </span>
                      </td>
                      <td>
                        {item.exchangeRequestedAt ? formatDate(item.exchangeRequestedAt) : '—'}
                      </td>
                      <td>
                        <StatusBadge status={item.exchangeStatus} testId="admin-exchange-status" />
                      </td>
                      <td className="admin-table__actions">
                        <Link
                          to={`/admin/pedidos/${exchange.orderId}`}
                          className="btn btn--ghost btn--sm"
                          data-testid="admin-exchange-open"
                        >
                          Analisar
                        </Link>
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        )}

        {total > PAGE_SIZE && (
          <div className="admin-pagination">
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
              data-testid="admin-orders-prev"
            >
              Anterior
            </button>
            <span className="muted small">
              Página {page} de {pageCount}
            </span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={page >= pageCount || loading}
              data-testid="admin-orders-next"
            >
              Próxima
            </button>
          </div>
        )}
      </section>
    </section>
  );
}
