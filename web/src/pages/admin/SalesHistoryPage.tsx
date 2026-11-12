import { useEffect, useMemo, useState } from 'react';
import { api, formatBRL } from '../../api';
import { SalesLineChart } from '../../components/SalesLineChart';
import type { Platform, SalesHistory } from '../../types';

const PALETTE = ['#38bdf8', '#f472b6', '#fbbf24', '#34d399', '#a78bfa', '#fb7185'];

// Cores de marca das plataformas, usadas nas linhas do gráfico e nos indicadores.
const BRAND_COLORS: Record<string, string> = {
  playstation: '#0070d1', // azul PlayStation
  xbox: '#107c10', // verde Xbox
  'nintendo-switch': '#e60012', // vermelho Nintendo
};

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, index) => CURRENT_YEAR - 5 + index);

function toMonthInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function defaultPeriod() {
  const today = new Date();
  return {
    start: toMonthInput(new Date(today.getFullYear(), today.getMonth() - 5, 1)),
    end: toMonthInput(today),
  };
}

function MonthYearSelects({
  label,
  value,
  onChange,
  testId,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  testId: string;
}) {
  const [year, month] = value.split('-').map(Number);

  return (
    <div className="field field--compact">
      <span>{label}</span>
      <div className="month-year-selects" data-testid={testId}>
        <select
          aria-label={`${label} — mês`}
          value={month}
          onChange={(event) =>
            onChange(`${year}-${String(Number(event.target.value)).padStart(2, '0')}`)
          }
          data-testid={`${testId}-month`}
        >
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={index + 1}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label} — ano`}
          value={year}
          onChange={(event) =>
            onChange(`${event.target.value}-${String(month).padStart(2, '0')}`)
          }
          data-testid={`${testId}-year`}
        >
          {YEAR_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function SalesHistoryPage() {
  const [period, setPeriod] = useState(defaultPeriod);
  const [categories, setCategories] = useState<Platform[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [data, setData] = useState<SalesHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Incrementa a cada consulta concluída para reiniciar a animação de "atualizado"
  // nos indicadores e no gráfico, tornando visível a mudança de período/categoria.
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    api<{ platforms: Platform[] }>('/catalog/platforms')
      .then((result) => {
        setCategories(result.platforms);
        setSelectedIds(result.platforms.map((platform) => platform.id));
      })
      .catch(() => {
        setLoading(false);
        setError('Não foi possível carregar as categorias de produtos.');
      });
  }, []);

  const selectionKey = selectedIds.join(',');
  const rangeInvalid = Boolean(period.start && period.end && period.end < period.start);

  useEffect(() => {
    if (!categories || selectedIds.length === 0) return;
    if (rangeInvalid) {
      setData(null);
      setLoading(false);
      setError('O mês final não pode ser anterior ao mês inicial (RF0056).');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        start: period.start,
        end: period.end,
        categories: selectionKey,
      });
      api<SalesHistory>(`/admin/sales-history?${params.toString()}`)
        .then((result) => {
          if (!cancelled) {
            setData(result);
            setRevision((current) => current + 1);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setData(null);
            setError(err instanceof Error ? err.message : 'Erro ao consultar o histórico de vendas.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [categories, period.start, period.end, selectionKey, rangeInvalid]);

  const colors = useMemo(() => {
    const map: Record<string, string> = {};
    const taken = new Set<string>();
    let paletteIndex = 0;
    (categories ?? []).forEach((category) => {
      const brand = BRAND_COLORS[category.slug];
      if (brand) {
        map[category.id] = brand;
        taken.add(brand);
        return;
      }
      while (taken.has(PALETTE[paletteIndex % PALETTE.length])) paletteIndex += 1;
      const color = PALETTE[paletteIndex % PALETTE.length];
      map[category.id] = color;
      taken.add(color);
      paletteIndex += 1;
    });
    return map;
  }, [categories]);

  function toggleCategory(id: string) {
    setSelectedIds((current) => {
      if (!current.includes(id)) return [...current, id];
      if (current.length === 1) return current;
      return current.filter((item) => item !== id);
    });
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administração</p>
          <h1>Histórico de vendas</h1>
          <p className="muted">
            Compare as categorias de produtos (plataformas) ao longo dos meses. Somente compras com
            status ENTREGUE entram no cálculo (RF0055).
          </p>
        </div>
      </div>

      <section className="panel sales-filters">
        <MonthYearSelects
          label="Mês inicial"
          value={period.start}
          onChange={(value) => setPeriod((current) => ({ ...current, start: value }))}
          testId="sales-start"
        />

        <MonthYearSelects
          label="Mês final"
          value={period.end}
          onChange={(value) => setPeriod((current) => ({ ...current, end: value }))}
          testId="sales-end"
        />

        <div className="sales-filters__categories">
          <span className="sales-filters__label">Categorias comparadas</span>
          <div className="sales-category-list">
            {(categories ?? []).map((category) => {
              const checked = selectedIds.includes(category.id);
              return (
                <label
                  key={category.id}
                  className={`sales-category ${checked ? 'is-selected' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={checked && selectedIds.length === 1}
                    onChange={() => toggleCategory(category.id)}
                    data-testid={`sales-category-${category.slug}`}
                  />
                  <span
                    className="sales-category__dot"
                    style={{ background: colors[category.id] }}
                  />
                  {category.name}
                </label>
              );
            })}
          </div>
        </div>

        <p className="muted small sales-filters__hint" data-testid="sales-hint">
          A consulta é refeita automaticamente ao mudar o período ou as categorias
          (RF0055–RF0057).
        </p>
      </section>

      {error && (
        <p className="alert alert--error" data-testid="sales-error">
          {error}
        </p>
      )}

      <section className="admin-stats" key={`stats-${revision}`}>
        <div className="admin-stat">
          <span className="muted small">Vendas no período</span>
          <strong data-testid="sales-total">{data ? formatBRL(data.totalCents) : '—'}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Pedidos entregues</span>
          <strong data-testid="sales-orders">{data ? data.orderCount : '—'}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Categorias comparadas</span>
          <strong>{selectedIds.length}</strong>
        </div>
        <div className="admin-stat">
          <span className="muted small">Meses no período</span>
          <strong data-testid="sales-buckets">{data ? data.buckets.length : '—'}</strong>
        </div>
      </section>

      <section className="panel">
        <header className="panel__header">
          <div>
            <h2>Evolução mensal das vendas</h2>
            <p className="muted small">
              Valor total de vendas em reais (R$), agrupado por mês/ano dentro do período. Compras
              em outros status não são contabilizadas.
            </p>
          </div>
        </header>

        <div className="sales-chart-area" key={`chart-${revision}`}>
          {loading && !data && <p className="muted">Consultando histórico de vendas…</p>}
          {!loading && data && data.orderCount === 0 && (
            <div className="empty-state" data-testid="sales-empty">
              <h3>Nenhuma venda ENTREGUE no período</h3>
              <p className="muted">Ajuste os meses ou selecione outras categorias para comparar.</p>
            </div>
          )}
          {data && data.orderCount > 0 && (
            <SalesLineChart buckets={data.buckets} series={data.series} colors={colors} />
          )}
        </div>
      </section>
    </section>
  );
}
