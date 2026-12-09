import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useChartViewport } from './useChartViewport';

export interface PurchasePricePoint {
  key: string;
  label: string;
  fullLabel: string;
  avgPrice: number | null;
  minPrice: number;
  maxPrice: number;
  kg: number;
  spent: number;
  count: number;
}

export interface PurchasePriceSeries {
  id: string;
  name: string;
  color?: string;
  points: PurchasePricePoint[];
}

export interface PurchasePriceAlertThresholds {
  refPrice?: number;
  minPrice?: number;
  maxPrice?: number;
  marketPrice?: number;
}

export interface PurchasePriceChartOptions {
  formatAr?: (value: number) => string;
  formatKg?: (value: number) => string;
  formatCompactAr?: (value: number) => string;
  emptyText?: string;
  alertRule?: PurchasePriceAlertThresholds | null;
}

const SERIES_PALETTE = [
  '#4f46e5',
  '#15803d',
  '#b45309',
  '#0e7490',
  '#7c3aed',
  '#be123c',
];

const defaultAr = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} Ar`;

const defaultKg = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} kg`;

const defaultCompactAr = (v: number): string => {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1e6) {
    return `${sign}${(abs / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
  }
  if (abs >= 1e3) {
    return `${sign}${Math.round(abs / 1e3)} k`;
  }
  return `${sign}${Math.round(abs)}`;
};

const formatPriceKg = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} Ar/kg`;

interface ColoredSeries extends PurchasePriceSeries {
  color: string;
  activePoints: Array<PurchasePricePoint & { avgPrice: number }>;
  weightedAvg: number;
  lastPoint: (PurchasePricePoint & { avgPrice: number }) | undefined;
}

interface ChartDatum {
  key: string;
  label: string;
  fullLabel: string;
  [seriesKey: string]: string | number | PurchasePricePoint | null | undefined;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    color?: string;
    payload?: ChartDatum;
  }>;
  seriesList: ColoredSeries[];
  isMulti: boolean;
  formatAr: (v: number) => string;
  formatKg: (v: number) => string;
}

function PriceChartTooltip({
  active,
  payload,
  seriesList,
  isMulti,
  formatAr,
  formatKg,
}: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const entries = seriesList
    .map((s, idx) => {
      const pt = row[`__meta_${idx}`] as PurchasePricePoint | undefined;
      if (!pt || pt.avgPrice == null || pt.count <= 0) return null;
      return { series: s, point: pt };
    })
    .filter((item): item is { series: ColoredSeries; point: PurchasePricePoint } => item !== null);

  if (!entries.length) return null;

  return (
    <div
      className="ana-line-tip"
      style={{
        position: 'static',
        pointerEvents: 'none',
        minWidth: 0,
        maxWidth: 'min(320px, calc(100vw - 32px))',
      }}
    >
      <div className="ana-line-tip-hd">{row.fullLabel}</div>
      <div className="ana-line-tip-list">
        {!isMulti && entries[0] ? (
          <>
            <div className="ana-line-tip-row">
              <span>Prix moyen pondéré</span>
              <b className="saas-mono">{formatPriceKg(entries[0].point.avgPrice ?? 0)}</b>
            </div>
            {entries[0].point.count > 1 && entries[0].point.minPrice !== entries[0].point.maxPrice && (
              <div className="ana-line-tip-row">
                <span>Fourchette</span>
                <b className="saas-mono">
                  {Math.round(entries[0].point.minPrice).toLocaleString('fr-FR')} –{' '}
                  {formatPriceKg(entries[0].point.maxPrice)}
                </b>
              </div>
            )}
            <div className="ana-line-tip-row">
              <span>Quantité achetée</span>
              <b className="saas-mono">
                {formatKg(entries[0].point.kg)} · {entries[0].point.count} lot(s)
              </b>
            </div>
            <div className="ana-line-tip-row">
              <span>Montant total</span>
              <b className="saas-mono">{formatAr(entries[0].point.spent)}</b>
            </div>
          </>
        ) : (
          entries.map(({ series, point }) => (
            <div className="ana-line-tip-row" key={series.id}>
              <span className="ana-line-tip-nm">
                <i style={{ background: series.color }} />
                <span>{series.name}</span>
              </span>
              <b className="saas-mono">{formatPriceKg(point.avgPrice ?? 0)}</b>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface PurchasePriceChartViewProps {
  seriesList: PurchasePriceSeries[];
  options: PurchasePriceChartOptions;
}

function PurchasePriceChartView({
  seriesList,
  options,
}: PurchasePriceChartViewProps) {
  const { ref: wrapRef, isXs, isMobile } = useChartViewport();
  const formatAr = options.formatAr ?? defaultAr;
  const formatKg = options.formatKg ?? defaultKg;
  const formatCompactAr = options.formatCompactAr ?? defaultCompactAr;

  const validSeries = seriesList.filter((s) =>
    s.points.some((p) => p.avgPrice != null && p.count > 0),
  );

  if (!validSeries.length) {
    return (
      <div className="ana-line-empty mut">
        {options.emptyText ??
          'Aucune commande avec prix d’achat enregistrée pour ce produit.'}
      </div>
    );
  }

  const isMulti = validSeries.length > 1;
  const periods = validSeries[0].points.map((p) => ({
    key: p.key,
    label: p.label,
    fullLabel: p.fullLabel,
  }));

  const coloredSeries: ColoredSeries[] = validSeries.map((s, idx) => {
    const activePoints = s.points.filter(
      (p): p is PurchasePricePoint & { avgPrice: number } =>
        p.avgPrice != null && p.count > 0,
    );
    const kgSum = activePoints.reduce((acc, p) => acc + p.kg, 0);
    const spentSum = activePoints.reduce((acc, p) => acc + p.spent, 0);
    const wAvg =
      kgSum > 0
        ? spentSum / kgSum
        : activePoints.reduce((acc, p) => acc + p.avgPrice, 0) /
          Math.max(1, activePoints.length);
    return {
      ...s,
      color: s.color ?? SERIES_PALETTE[idx % SERIES_PALETTE.length],
      activePoints,
      weightedAvg: wAvg,
      lastPoint: activePoints[activePoints.length - 1],
    };
  });

  const allActive = coloredSeries.flatMap((s) => s.activePoints);
  const totalKg = allActive.reduce((acc, p) => acc + p.kg, 0);
  const totalSpent = allActive.reduce((acc, p) => acc + p.spent, 0);
  const totalCount = allActive.reduce((acc, p) => acc + p.count, 0);
  const weightedAvg =
    totalKg > 0
      ? totalSpent / totalKg
      : allActive.reduce((acc, p) => acc + p.avgPrice, 0) /
        Math.max(1, allActive.length);

  const minPrice = Math.min(...allActive.map((p) => p.minPrice));
  const maxPrice = Math.max(...allActive.map((p) => p.maxPrice));

  const primaryActive = coloredSeries[0].activePoints;
  const firstPt = primaryActive[0];
  const lastPt = primaryActive[primaryActive.length - 1];
  const deltaPct =
    !isMulti && firstPt && lastPt && firstPt.avgPrice > 0 && primaryActive.length > 1
      ? ((lastPt.avgPrice - firstPt.avgPrice) / firstPt.avgPrice) * 100
      : null;

  const deltaTxt =
    deltaPct == null
      ? `${primaryActive.length} période(s)`
      : `${deltaPct > 0 ? '+' : ''}${deltaPct.toLocaleString('fr-FR', {
          maximumFractionDigits: 1,
        })} % vs début`;

  const rule = !isMulti && options.alertRule ? options.alertRule : null;
  const thresholdVals = rule
    ? [rule.minPrice, rule.maxPrice, rule.refPrice, rule.marketPrice].filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
      )
    : [];
  const rawMin = Math.min(...allActive.map((p) => p.avgPrice), ...thresholdVals);
  const rawMax = Math.max(...allActive.map((p) => p.avgPrice), ...thresholdVals);
  const span = Math.max(100, rawMax - rawMin);
  const yMin = Math.max(0, Math.floor((rawMin - span * 0.25) / 50) * 50);
  const yMax = Math.ceil((rawMax + span * 0.2) / 50) * 50 || yMin + 500;

  const chartData: ChartDatum[] = periods.map((period, pIdx) => {
    const row: ChartDatum = {
      key: period.key,
      label: period.label,
      fullLabel: period.fullLabel,
    };
    coloredSeries.forEach((s, sIdx) => {
      const pt = s.points[pIdx];
      row[`s_${sIdx}`] = pt && pt.avgPrice != null && pt.count > 0 ? Math.round(pt.avgPrice) : null;
      row[`__meta_${sIdx}`] = pt;
    });
    return row;
  });

  const kpis: Array<{ label: string; value: string; tone?: string; sub: string }> = [
    {
      label: isMulti ? 'Prix moyen global' : 'Prix moyen pondéré',
      value: formatPriceKg(weightedAvg),
      sub: `${totalCount} commande(s) · ${formatKg(totalKg)}`,
    },
    {
      label: isMulti ? 'Produits comparés' : 'Dernier prix d’achat',
      value: isMulti
        ? `${coloredSeries.length} produit(s)`
        : formatPriceKg(lastPt?.avgPrice ?? 0),
      tone:
        !isMulti && deltaPct != null
          ? deltaPct < -1
            ? 'ok'
            : deltaPct > 5
              ? 'no'
              : ''
          : '',
      sub: isMulti
        ? `${periods.length} période(s)`
        : `${lastPt?.fullLabel ?? ''} · ${deltaTxt}`,
    },
    {
      label: 'Fourchette min / max',
      value: `${Math.round(minPrice).toLocaleString('fr-FR')} – ${formatPriceKg(maxPrice)}`,
      sub: `Écart : ${formatPriceKg(Math.max(0, maxPrice - minPrice))}`,
    },
    {
      label: 'Volume d’achats cumulé',
      value: formatAr(totalSpent),
      sub: `${formatKg(totalKg)} achetés`,
    },
  ];

  const stageHeight = isXs ? 235 : isMobile ? 255 : 280;
  const yAxisWidth = isXs ? 52 : isMobile ? 60 : 74;

  return (
    <div className="ana-line-wrap" ref={wrapRef}>
      <div className="ana-line-kpis">
        {kpis.map((item) => (
          <div
            key={item.label}
            className={`ana-line-kpi${item.tone ? ` is-${item.tone}` : ''}`}
          >
            <span className="ana-line-kl">{item.label}</span>
            <b className="ana-line-kv saas-mono">{item.value}</b>
            <small className="ana-line-ks">{item.sub}</small>
          </div>
        ))}
      </div>

      <div
        className="ana-line-stage"
        style={{ width: '100%', height: stageHeight }}
        role="img"
        aria-label={`Évolution du prix d’achat moyen : ${coloredSeries.map((s) => s.name).join(', ')}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{
              top: 16,
              right: isMobile ? 8 : 18,
              left: isMobile ? 0 : 6,
              bottom: 8,
            }}
          >
            <CartesianGrid
              stroke="var(--saas-bd, #e2e8f0)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{
                fill: 'var(--mut, #64748b)',
                fontSize: isXs ? 10 : 11,
                fontWeight: 600,
              }}
              tickLine={false}
              axisLine={{ stroke: 'var(--saas-bd, #e2e8f0)' }}
              minTickGap={isXs ? 30 : isMobile ? 22 : 16}
            />
            <YAxis
              domain={[yMin, yMax]}
              width={yAxisWidth}
              tick={{
                fill: 'var(--mut, #64748b)',
                fontSize: isXs ? 10 : 11,
                fontWeight: 600,
              }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `${formatCompactAr(Number(v))}/kg`}
            />
            <Tooltip
              cursor={{
                stroke: 'var(--p, #4f46e5)',
                strokeWidth: 1.5,
                strokeDasharray: '3 3',
              }}
              content={
                <PriceChartTooltip
                  seriesList={coloredSeries}
                  isMulti={isMulti}
                  formatAr={formatAr}
                  formatKg={formatKg}
                />
              }
            />
            {!isMulti && weightedAvg > 0 && (
              <ReferenceLine
                y={Math.round(weightedAvg)}
                stroke="var(--mut, #64748b)"
                strokeDasharray="4 4"
                strokeOpacity={0.85}
                label={{
                  value: isXs
                    ? `Moy. ${formatCompactAr(weightedAvg)}/kg`
                    : `Moy. ${formatPriceKg(weightedAvg)}`,
                  position: 'insideTopRight',
                  fill: 'var(--mut, #64748b)',
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 600,
                }}
              />
            )}
            {rule && rule.maxPrice && rule.maxPrice > 0 && (
              <ReferenceLine
                y={Math.round(rule.maxPrice)}
                stroke="var(--no, #dc2626)"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                label={{
                  value: `Plafond ${formatCompactAr(rule.maxPrice)}/kg`,
                  position: 'insideTopLeft',
                  fill: 'var(--no, #dc2626)',
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 600,
                }}
              />
            )}
            {rule && rule.minPrice && rule.minPrice > 0 && (
              <ReferenceLine
                y={Math.round(rule.minPrice)}
                stroke="var(--ok, #16a34a)"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                label={{
                  value: `Plancher ${formatCompactAr(rule.minPrice)}/kg`,
                  position: 'insideBottomLeft',
                  fill: 'var(--ok, #16a34a)',
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 600,
                }}
              />
            )}
            {rule && rule.refPrice && rule.refPrice > 0 && (
              <ReferenceLine
                y={Math.round(rule.refPrice)}
                stroke="var(--wa, #d97706)"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                label={{
                  value: `Réf. ${formatCompactAr(rule.refPrice)}/kg`,
                  position: 'insideBottomRight',
                  fill: 'var(--wa, #d97706)',
                  fontSize: isMobile ? 10 : 11,
                  fontWeight: 600,
                }}
              />
            )}
            {coloredSeries.map((s, idx) => (
              <Line
                key={s.id}
                type="monotone"
                dataKey={`s_${idx}`}
                name={s.name}
                stroke={s.color}
                strokeWidth={2.5}
                connectNulls
                dot={{
                  r: s.activePoints.length <= 1 ? 5.5 : 4,
                  fill: s.color,
                  stroke: 'var(--sf, #ffffff)',
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 6,
                  fill: s.color,
                  stroke: 'var(--sf, #ffffff)',
                  strokeWidth: 2,
                }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {isMulti && (
        <div className="ana-line-legend">
          {coloredSeries.map((s) => (
            <span className="ana-line-leg-it" key={s.id}>
              <i style={{ background: s.color }} />
              <span>{s.name}</span>
              <b className="saas-mono">
                {s.lastPoint ? formatPriceKg(s.lastPoint.avgPrice) : formatPriceKg(s.weightedAvg)}
              </b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const mountedRoots = new WeakMap<HTMLElement, Root>();

export function renderPurchasePriceChart(
  container: HTMLElement | null,
  seriesList: PurchasePriceSeries[],
  options: PurchasePriceChartOptions = {},
): void {
  if (!container) return;
  let root = mountedRoots.get(container);
  if (!root) {
    container.innerHTML = '';
    root = createRoot(container);
    mountedRoots.set(container, root);
  }
  root.render(
    <PurchasePriceChartView seriesList={seriesList} options={options} />,
  );
}
