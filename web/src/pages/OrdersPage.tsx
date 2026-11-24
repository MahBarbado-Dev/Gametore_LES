import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatBRL, formatDate } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import type { OrderSummary } from '../types';

export function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ orders: OrderSummary[] }>('/orders')
      .then((data) => setOrders(data.orders))
      .catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar pedidos.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Meus pedidos</h1>
          <p className="muted">Acompanhe as compras realizadas na GameStore.</p>
        </div>
      </div>

      {loading && <p className="muted">Carregando pedidos…</p>}
      {error && <p className="alert alert--error">{error}</p>}

      {!loading && !error && orders.length === 0 && (
        <div className="empty-state" data-testid="orders-empty">
          <h2>Você ainda não fez pedidos</h2>
          <p className="muted">Quando finalizar uma compra, ela aparecerá aqui.</p>
          <Link to="/" className="btn btn--primary">
            Ver catálogo
          </Link>
        </div>
      )}

      {orders.length > 0 && (
        <div className="order-list">
          {orders.map((order) => (
            <Link to={`/orders/${order.id}`} className="order-row" key={order.id} data-testid="order-row">
              <div className="order-row__main">
                <strong>{order.number}</strong>
                <span className="muted small">{formatDate(order.createdAt)}</span>
                <span className="muted small">
                  {order.itemCount} item(ns) · {order.titles.join(', ')}
                </span>
                {order.exchangeCount > 0 && (
                  <span className="tag tag--green">{order.exchangeCount} troca(s)</span>
                )}
              </div>
              <StatusBadge status={order.status} />
              <strong>{formatBRL(order.totalCents - order.couponAppliedCents)}</strong>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
