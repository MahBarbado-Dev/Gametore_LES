import { useMemo, useState } from 'react';
import { formatBRL } from '../api';
import type { SalesBucket, SalesSeries } from '../types';

type HoverPoint = { seriesIndex: number; bucketIndex: number };

const WIDTH = 960;
const HEIGHT = 380;
const PADDING = { top: 24, right: 26, bottom: 54, left: 108 };
const PLOT_WIDTH = WIDTH - PADDING.left - PADDING.right;
const PLOT_HEIGHT = HEIGHT - PADDING.top - PADDING.bottom;
const TICK_COUNT = 4;

function niceStep(raw: number) {
  const exponent = Math.floor(Math.log10(raw));
  const fraction = raw / 10 ** exponent;
  const nice =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * 10 ** exponent;
}

export function SalesLineChart({
  buckets,
  series,
  colors,
}: {
  buckets: SalesBucket[];
  series: SalesSeries[];
  colors: Record<string, string>;
}) {
  const [hover, setHover] = useState<HoverPoint | null>(null);

  const maxCents = useMemo(
    () => Math.max(0, ...series.flatMap((item) => item.totalsCents)),
    [series],
  );
  const step = maxCents > 0 ? niceStep(maxCents / TICK_COUNT) : 1000;
  const axisMax = step * TICK_COUNT;
  const ticks = Array.from({ length: TICK_COUNT + 1 }, (_, index) => Math.round(step * index));

  const xFor = (index: number) =>
    buckets.length <= 1
      ? PADDING.left + PLOT_WIDTH / 2
      : PADDING.left + (PLOT_WIDTH * index) / (buckets.length - 1);
  const yFor = (cents: number) => PADDING.top + PLOT_HEIGHT - (cents / axisMax) * PLOT_HEIGHT;

  const labelStep = Math.max(1, Math.ceil(buckets.length / 12));
  const hovered = hover ? series[hover.seriesIndex] : null;
  const hoveredValue = hover && hovered ? hovered.totalsCents[hover.bucketIndex] : 0;
  const tooltipX = hover
    ? Math.min(WIDTH - PADDING.right - 96, Math.max(PADDING.left + 96, xFor(hover.bucketIndex)))
    : 0;
  const tooltipPointY = yFor(hoveredValue);
  const tooltipY = tooltipPointY < PADDING.top + 72 ? tooltipPointY + 16 : tooltipPointY - 64;

  return (
    <div className="sales-chart" data-testid="sales-chart">
      <div className="sales-chart__scroll">
        <div className="sales-chart__frame">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label="Gráfico de linhas do histórico de vendas por categoria, em reais, agrupado por mês/ano"
          >
            {ticks.map((tick, index) => {
              const y = yFor(tick);
              return (
                <g key={`tick-${index}`}>
                  <line
                    x1={PADDING.left}
                    x2={WIDTH - PADDING.right}
                    y1={y}
                    y2={y}
                    stroke="rgba(139, 160, 189, 0.18)"
                    strokeDasharray={index === 0 ? undefined : '4 5'}
                  />
                  <text
                    x={PADDING.left - 12}
                    y={y + 4}
                    textAnchor="end"
                    className="sales-chart__axis-label"
                  >
                    {formatBRL(tick)}
                  </text>
                </g>
              );
            })}

            {buckets.map((bucket, index) =>
              index % labelStep === 0 ? (
                <text
                  key={bucket.key}
                  x={xFor(index)}
                  y={HEIGHT - PADDING.bottom + 26}
                  textAnchor="middle"
                  className="sales-chart__axis-label"
                >
                  {bucket.label}
                </text>
              ) : null,
            )}

            {hover && (
              <line
                x1={xFor(hover.bucketIndex)}
                x2={xFor(hover.bucketIndex)}
                y1={PADDING.top}
                y2={PADDING.top + PLOT_HEIGHT}
                stroke="rgba(232, 238, 248, 0.3)"
                strokeDasharray="3 4"
              />
            )}

            {series.map((item, seriesIndex) => {
              const color = colors[item.categoryId] ?? '#3b82f6';
              const points = item.totalsCents
                .map((value, index) => `${xFor(index)},${yFor(value)}`)
                .join(' ');
              return (
                <g key={item.categoryId}>
                  <polyline
                    points={points}
                    fill="none"
                    stroke={color}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {item.totalsCents.map((value, bucketIndex) => {
                    const isHovered =
                      hover?.seriesIndex === seriesIndex && hover.bucketIndex === bucketIndex;
                    return (
                      <g key={`${item.categoryId}-${bucketIndex}`}>
                        <circle
                          cx={xFor(bucketIndex)}
                          cy={yFor(value)}
                          r={11}
                          fill="transparent"
                          data-testid={`sales-point-${item.slug}-${buckets[bucketIndex]?.key}`}
                          onMouseEnter={() => setHover({ seriesIndex, bucketIndex })}
                          onMouseLeave={() => setHover(null)}
                        />
                        <circle
                          cx={xFor(bucketIndex)}
                          cy={yFor(value)}
                          r={isHovered ? 5.5 : 3.5}
                          fill="var(--panel)"
                          stroke={color}
                          strokeWidth={2}
                          pointerEvents="none"
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {hover && hovered && (
              <g className="sales-chart__tooltip" data-testid="sales-tooltip" pointerEvents="none">
                <rect x={tooltipX - 96} y={tooltipY} width={192} height={50} rx={9} />
                <text
                  x={tooltipX}
                  y={tooltipY + 18}
                  textAnchor="middle"
                  className="sales-chart__tooltip-title"
                  fill={colors[hovered.categoryId] ?? '#3b82f6'}
                >
                  {hovered.name}
                </text>
                <text x={tooltipX} y={tooltipY + 35} textAnchor="middle" className="sales-chart__tooltip-value">
                  {buckets[hover.bucketIndex]?.longLabel} · {formatBRL(hoveredValue)}
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>

      <ul className="sales-chart__legend" data-testid="sales-chart-legend">
        {series.map((item) => (
          <li key={item.categoryId}>
            <span
              className="sales-chart__swatch"
              style={{ background: colors[item.categoryId] ?? '#3b82f6' }}
            />
            <span>{item.name}</span>
            <strong>{formatBRL(item.totalsCents.reduce((sum, value) => sum + value, 0))}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
