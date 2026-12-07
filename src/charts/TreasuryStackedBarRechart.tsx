import React, { useMemo, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useChartViewport } from './useChartViewport';

export interface TreasuryMonthPoint {
  k: string;
  label: string;
  fullLabel: string;
  openBal: number;
  inflows: number;
  outflows: number;
  fixedCosts: number;
  purchasesOut: number;
  netVar: number;
  cumulBal: number;
  soudure: boolean;
  index: number;
}

export interface TreasuryStackedChartOptions {
  formatAr?: (value: number) => string;
  formatCompactAr?: (value: number) => string;
  onSelectMonth?: (index: number, point: TreasuryMonthPoint) => void;
  emptyText?: string;
}

type ChartMode = 'balance' | 'flows';

interface TreasuryDatum extends TreasuryMonthPoint {
  carryPos: number;
  carryNeg: number;
  inflowsBar: number;
  purchasesNeg: number;
  fixedNeg: number;
}

const defaultAr = (v: number): string =>
  `${Math.round(v).toLocaleString('fr-FR')} Ar`;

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

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TreasuryDatum }>;
  formatAr: (v: number) => string;
}

function TreasuryStackedTooltip({
  active,
  payload,
  formatAr,
}: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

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
      <div className="ana-line-tip-hd" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span>{d.fullLabel}</span>
        {d.soudure && (
          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#d97706' }}>
            Soudure
          </span>
        )}
      </div>
      <div className="ana-line-tip-list">
        <div className="ana-line-tip-row">
          <span className="ana-line-tip-nm">
            <i style={{ background: '#6366f1' }} />
            <span>Solde début de mois</span>
          </span>
          <b className={`saas-mono ${d.openBal < 0 ? 'no' : ''}`}>
            {formatAr(d.openBal)}
          </b>
        </div>
        <div className="ana-line-tip-row">
          <span className="ana-line-tip-nm">
            <i style={{ background: '#10b981' }} />
            <span>Entrées prévues</span>
          </span>
          <b className="saas-mono ok">+{formatAr(d.inflows)}</b>
        </div>
        <div className="ana-line-tip-row">
          <span className="ana-line-tip-nm">
            <i style={{ background: '#f97316' }} />
            <span>Achats fournisseurs</span>
          </span>
          <b className="saas-mono">−{formatAr(d.purchasesOut)}</b>
        </div>
        <div className="ana-line-tip-row">
          <span className="ana-line-tip-nm">
            <i style={{ background: '#ef4444' }} />
            <span>Charges fixes</span>
          </span>
          <b className="saas-mono">−{formatAr(d.fixedCosts)}</b>
        </div>
        <div
          className="ana-line-tip-row"
          style={{
            borderTop: '1px solid var(--saas-bd, #e2e8f0)',
            paddingTop: 6,
            marginTop: 4,
          }}
        >
          <span>Variation nette</span>
          <b className={`saas-mono ${d.netVar < 0 ? 'no' : 'ok'}`}>
            {d.netVar >= 0 ? '+' : ''}
            {formatAr(d.netVar)}
          </b>
        </div>
        <div className="ana-line-tip-row">
          <span className="ana-line-tip-nm">
            <i style={{ background: d.cumulBal < 0 ? '#dc2626' : '#0f172a' }} />
            <span>Solde cumulé fin de mois</span>
          </span>
          <b className={`saas-mono ${d.cumulBal < 0 ? 'no' : 'ok'}`}>
            {formatAr(d.cumulBal)}
          </b>
        </div>
      </div>
    </div>
  );
}

interface TreasuryStackedBarViewProps {
  months: TreasuryMonthPoint[];
  options: TreasuryStackedChartOptions;
}

function TreasuryStackedBarView({
  months,
  options,
}: TreasuryStackedBarViewProps) {
  const [mode, setMode] = useState<ChartMode>('balance');
  const { ref: wrapRef, isXs, isMobile, isTablet } = useChartViewport();
  const formatAr = options.formatAr ?? defaultAr;
  const formatCompactAr = options.formatCompactAr ?? defaultCompactAr;

  const chartData: TreasuryDatum[] = useMemo(
    () =>
      months.map((m) => ({
        ...m,
        carryPos: Math.max(0, m.openBal),
        carryNeg: Math.min(0, m.openBal),
        inflowsBar: Math.max(0, m.inflows),
        purchasesNeg: -Math.max(0, m.purchasesOut),
        fixedNeg: -Math.max(0, m.fixedCosts),
      })),
    [months],
  );

  const soudureRanges = useMemo(() => {
    const ranges: Array<{ x1: string; x2: string }> = [];
    let start: string | null = null;
    let prev: string | null = null;
    for (const d of chartData) {
      if (d.soudure) {
        if (!start) start = d.label;
        prev = d.label;
      } else if (start && prev) {
        ranges.push({ x1: start, x2: prev });
        start = null;
        prev = null;
      }
    }
    if (start && prev) {
      ranges.push({ x1: start, x2: prev });
    }
    return ranges;
  }, [chartData]);

  if (!chartData.length) {
    return (
      <div className="ana-line-empty mut">
        {options.emptyText ??
          'Aucune donnée disponible pour projeter la trésorerie sur 12 mois.'}
      </div>
    );
  }

  const handlePointClick = (entry: unknown) => {
    if (!options.onSelectMonth || !entry || typeof entry !== 'object') return;
    const obj = entry as { payload?: TreasuryDatum; index?: number };
    const pt = obj.payload;
    if (pt) {
      options.onSelectMonth(pt.index, pt);
    }
  };

  const stageHeight = isXs ? 270 : isMobile ? 290 : 320;
  const yAxisWidth = isXs ? 48 : isMobile ? 56 : 74;
  const tickAngle = isXs ? -42 : isMobile ? -34 : isTablet ? -18 : 0;
  const needsAngle = tickAngle !== 0;

  return (
    <div className="saas-bud-rechart-wrap" ref={wrapRef}>
      <div className="saas-bud-rechart-bar">
        <div
          className="saas-bud-rechart-modes"
          role="tablist"
          aria-label="Mode du graphique de trésorerie"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'balance'}
            className={`saas-bud-mode-btn${mode === 'balance' ? ' is-active' : ''}`}
            onClick={() => setMode('balance')}
          >
            Évolution du solde (empilée)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'flows'}
            className={`saas-bud-mode-btn${mode === 'flows' ? ' is-active' : ''}`}
            onClick={() => setMode('flows')}
          >
            Entrées vs Sorties empilées
          </button>
        </div>
        <span className="mut" style={{ fontSize: 12 }}>
          Cliquez sur un mois pour inspecter ses écritures
        </span>
      </div>

      <div
        className="saas-bud-rechart-stage"
        style={{ width: '100%', height: stageHeight }}
        role="img"
        aria-label="Graphique en barres empilées de la trésorerie projetée sur 12 mois"
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            stackOffset={mode === 'balance' ? 'sign' : 'none'}
            margin={{
              top: 14,
              right: isMobile ? 8 : 16,
              left: isMobile ? 0 : 6,
              bottom: needsAngle ? 12 : 8,
            }}
            barCategoryGap={isMobile ? '16%' : '22%'}
          >
            <CartesianGrid
              stroke="var(--saas-bd, #e2e8f0)"
              strokeDasharray="3 3"
              vertical={false}
            />
            {soudureRanges.map((rg, idx) => (
              <ReferenceArea
                key={`${rg.x1}-${idx}`}
                x1={rg.x1}
                x2={rg.x2}
                fill="rgba(217, 119, 6, 0.08)"
                ifOverflow="extendDomain"
              />
            ))}
            <XAxis
              dataKey="label"
              tick={{
                fill: 'var(--mut, #64748b)',
                fontSize: isXs ? 9.5 : 11,
                fontWeight: 600,
              }}
              tickLine={false}
              axisLine={{ stroke: 'var(--saas-bd, #e2e8f0)' }}
              interval={0}
              angle={tickAngle}
              textAnchor={needsAngle ? 'end' : 'middle'}
              height={isXs ? 52 : isMobile ? 46 : isTablet ? 38 : 30}
            />
            <YAxis
              width={yAxisWidth}
              tick={{
                fill: 'var(--mut, #64748b)',
                fontSize: isXs ? 10 : 11,
                fontWeight: 600,
              }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => formatCompactAr(Number(v))}
            />
            <ReferenceLine
              y={0}
              stroke="var(--no, #dc2626)"
              strokeDasharray="4 4"
              strokeOpacity={0.7}
            />
            <Tooltip
              cursor={{ fill: 'color-mix(in srgb, var(--p, #4f46e5) 6%, transparent)' }}
              content={<TreasuryStackedTooltip formatAr={formatAr} />}
            />

            {mode === 'balance' ? (
              <>
                <Bar
                  dataKey="carryPos"
                  stackId="evo"
                  name="Solde reporté (+)"
                  fill="#6366f1"
                  fillOpacity={0.72}
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
                <Bar
                  dataKey="inflowsBar"
                  stackId="evo"
                  name="Entrées prévues"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
                <Bar
                  dataKey="carryNeg"
                  stackId="evo"
                  name="Déficit reporté (−)"
                  fill="#991b1b"
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
                <Bar
                  dataKey="purchasesNeg"
                  stackId="evo"
                  name="Achats fournisseurs"
                  fill="#f97316"
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
                <Bar
                  dataKey="fixedNeg"
                  stackId="evo"
                  name="Charges fixes"
                  fill="#ef4444"
                  radius={[0, 0, 4, 4]}
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
              </>
            ) : (
              <>
                <Bar
                  dataKey="inflows"
                  stackId="in"
                  name="Entrées prévues"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
                <Bar
                  dataKey="purchasesOut"
                  stackId="out"
                  name="Achats fournisseurs"
                  fill="#f97316"
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
                <Bar
                  dataKey="fixedCosts"
                  stackId="out"
                  name="Charges fixes"
                  fill="#ef4444"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                  onClick={handlePointClick}
                  style={{ cursor: 'pointer' }}
                />
              </>
            )}

            <Line
              type="monotone"
              dataKey="cumulBal"
              name="Solde cumulé"
              stroke="var(--ink, #0f172a)"
              strokeWidth={2.5}
              dot={(props: {
                cx?: number;
                cy?: number;
                payload?: TreasuryDatum;
                index?: number;
              }) => {
                const { cx, cy, payload, index } = props;
                if (cx == null || cy == null || !payload) return <g key={`empty-${index}`} />;
                const isNeg = payload.cumulBal < 0;
                return (
                  <circle
                    key={`dot-${payload.k}`}
                    cx={cx}
                    cy={cy}
                    r={isNeg ? 5 : 4}
                    fill={isNeg ? '#dc2626' : '#10b981'}
                    stroke="var(--sf, #ffffff)"
                    strokeWidth={1.8}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      if (options.onSelectMonth) {
                        options.onSelectMonth(payload.index, payload);
                      }
                    }}
                  />
                );
              }}
              activeDot={{
                r: 6,
                fill: 'var(--p, #4f46e5)',
                stroke: 'var(--sf, #ffffff)',
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="saas-bud-legend" style={{ marginTop: 6 }}>
        {mode === 'balance' && (
          <span>
            <i style={{ background: '#6366f1' }} />
            Solde reporté (+)
          </span>
        )}
        <span>
          <i style={{ background: '#10b981' }} />
          Entrées prévues
        </span>
        <span>
          <i style={{ background: '#f97316' }} />
          Achats fournisseurs
        </span>
        <span>
          <i style={{ background: '#ef4444' }} />
          Charges fixes
        </span>
        <span>
          <i style={{ background: 'var(--ink, #0f172a)', height: 3, borderRadius: 2 }} />
          Solde cumulé fin de mois
        </span>
        <span>
          <i style={{ background: 'rgba(217, 119, 6, 0.25)', border: '1px solid rgba(217, 119, 6, 0.5)' }} />
          Soudure (nov.–mars)
        </span>
      </div>
    </div>
  );
}

const mountedRoots = new WeakMap<HTMLElement, Root>();

export function renderTreasuryStackedChart(
  container: HTMLElement | null,
  months: TreasuryMonthPoint[],
  options: TreasuryStackedChartOptions = {},
): void {
  if (!container) return;
  let root = mountedRoots.get(container);
  if (!root) {
    container.innerHTML = '';
    root = createRoot(container);
    mountedRoots.set(container, root);
  }
  root.render(<TreasuryStackedBarView months={months} options={options} />);
}
