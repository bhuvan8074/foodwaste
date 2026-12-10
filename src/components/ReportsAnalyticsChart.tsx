import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { FoodTerm, FoodWasteReport, FreshnessStatus, WasteStatus } from '../model/types';
import { convertToKg, formatCalendarDate, getFoodFreshness } from '../data/repository';

interface ReportsAnalyticsChartProps {
  reports: FoodWasteReport[];
  displayUnit: 'kg' | 'lbs';
}

type ChartMode = 'trend' | 'category' | 'term' | 'status';

const KG_TO_LBS = 2.20462;

const STATUS_COLORS: Record<string, string> = {
  [WasteStatus.CONSUMED]: '#059669',
  [WasteStatus.DONATED]: '#0284C7',
  [WasteStatus.RECYCLED]: '#0D9488',
  [WasteStatus.COMPLETED]: '#0EA5E9',
  [WasteStatus.REPORTED]: '#D97706',
  [WasteStatus.COLLECTED]: '#6366F1',
  [WasteStatus.WASTED]: '#E11D48',
};

const STATUS_BG_CLASSES: Record<string, string> = {
  [WasteStatus.CONSUMED]: 'bg-emerald-600',
  [WasteStatus.DONATED]: 'bg-sky-600',
  [WasteStatus.RECYCLED]: 'bg-teal-600',
  [WasteStatus.COMPLETED]: 'bg-sky-500',
  [WasteStatus.REPORTED]: 'bg-amber-600',
  [WasteStatus.COLLECTED]: 'bg-indigo-500',
  [WasteStatus.WASTED]: 'bg-rose-600',
};

function getSeriesSwatchClass(name?: string): string {
  if (!name) return 'bg-emerald-600';
  if (STATUS_BG_CLASSES[name]) return STATUS_BG_CLASSES[name];
  if (name === 'Saved') return 'bg-emerald-600';
  if (name === 'Waste') return 'bg-rose-600';
  if (name === 'Active') return 'bg-amber-600';
  return 'bg-zinc-500';
}

function toDisplayWeight(kg: number, displayUnit: 'kg' | 'lbs'): number {
  const val = displayUnit === 'lbs' ? kg * KG_TO_LBS : kg;
  return Number(val.toFixed(2));
}

function classifyBucket(report: FoodWasteReport): 'saved' | 'waste' | 'active' {
  if (report.status === WasteStatus.WASTED) return 'waste';
  if (
    report.status === WasteStatus.CONSUMED ||
    report.status === WasteStatus.RECYCLED ||
    report.status === WasteStatus.COMPLETED ||
    report.status === WasteStatus.DONATED
  ) {
    return 'saved';
  }
  const freshness = getFoodFreshness(report);
  if (freshness && freshness.status === FreshnessStatus.EXPIRED) {
    return 'waste';
  }
  return 'active';
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: { fullDate?: string; count?: number; pct?: number };
  }>;
  unitLabel: string;
}

const ChartTooltip: React.FC<CustomTooltipProps> = ({ active, label, payload, unitLabel }) => {
  if (!active || !payload || payload.length === 0) return null;
  const heading = payload[0]?.payload?.fullDate || label || payload[0]?.name || '';

  return (
    <div className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 px-3 py-2 shadow-lg text-xs">
      {heading && (
        <div className="font-display font-semibold text-zinc-900 dark:text-zinc-50 mb-1">
          {heading}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
              <span className={`w-2 h-2 rounded-xs shrink-0 ${getSeriesSwatchClass(entry.name)}`} />
              <span>{entry.name}</span>
            </span>
            <span className="font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
              {Number(entry.value || 0).toFixed(1)} {unitLabel}
              {entry.payload?.count !== undefined && ` (${entry.payload.count})`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const ReportsAnalyticsChart: React.FC<ReportsAnalyticsChartProps> = ({
  reports,
  displayUnit,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('trend');
  const unitLabel = displayUnit === 'lbs' ? 'lbs' : 'kg';

  const trendData = useMemo(() => {
    const byDate = new Map<string, { savedKg: number; wasteKg: number; activeKg: number }>();

    for (const report of reports) {
      const dateKey = report.date || 'Unknown';
      const entry = byDate.get(dateKey) || { savedKg: 0, wasteKg: 0, activeKg: 0 };
      const kg = convertToKg(report.quantity, report.unit);
      const bucket = classifyBucket(report);
      if (bucket === 'saved') entry.savedKg += kg;
      else if (bucket === 'waste') entry.wasteKg += kg;
      else entry.activeKg += kg;
      byDate.set(dateKey, entry);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([dateKey, vals]) => {
        const [, m, d] = dateKey.split('-').map(Number);
        const shortLabel =
          m && d
            ? new Date(2000, m - 1, d).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              })
            : dateKey;
        return {
          date: shortLabel,
          fullDate: formatCalendarDate(dateKey) || dateKey,
          Saved: toDisplayWeight(vals.savedKg, displayUnit),
          Waste: toDisplayWeight(vals.wasteKg, displayUnit),
          Tracked: toDisplayWeight(vals.activeKg, displayUnit),
        };
      });
  }, [reports, displayUnit]);

  const categoryData = useMemo(() => {
    const byCat = new Map<
      string,
      { savedKg: number; wasteKg: number; activeKg: number; totalKg: number }
    >();

    for (const report of reports) {
      const entry = byCat.get(report.category) || {
        savedKg: 0,
        wasteKg: 0,
        activeKg: 0,
        totalKg: 0,
      };
      const kg = convertToKg(report.quantity, report.unit);
      const bucket = classifyBucket(report);
      if (bucket === 'saved') entry.savedKg += kg;
      else if (bucket === 'waste') entry.wasteKg += kg;
      else entry.activeKg += kg;
      entry.totalKg += kg;
      byCat.set(report.category, entry);
    }

    return Array.from(byCat.entries())
      .sort((a, b) => b[1].totalKg - a[1].totalKg)
      .map(([category, vals]) => ({
        category,
        Saved: toDisplayWeight(vals.savedKg, displayUnit),
        Waste: toDisplayWeight(vals.wasteKg, displayUnit),
        Tracked: toDisplayWeight(vals.activeKg, displayUnit),
      }));
  }, [reports, displayUnit]);

  const termData = useMemo(() => {
    const buckets = {
      [FoodTerm.SHORT_TERM]: { label: 'Short-Term', savedKg: 0, wasteKg: 0, activeKg: 0, count: 0 },
      [FoodTerm.LONG_TERM]: { label: 'Long-Term', savedKg: 0, wasteKg: 0, activeKg: 0, count: 0 },
    };

    for (const report of reports) {
      const key =
        report.foodTerm === FoodTerm.LONG_TERM ? FoodTerm.LONG_TERM : FoodTerm.SHORT_TERM;
      const kg = convertToKg(report.quantity, report.unit);
      const b = classifyBucket(report);
      buckets[key].count += 1;
      if (b === 'saved') buckets[key].savedKg += kg;
      else if (b === 'waste') buckets[key].wasteKg += kg;
      else buckets[key].activeKg += kg;
    }

    return [buckets[FoodTerm.SHORT_TERM], buckets[FoodTerm.LONG_TERM]].map((item) => ({
      term: `${item.label} (${item.count})`,
      Saved: toDisplayWeight(item.savedKg, displayUnit),
      Waste: toDisplayWeight(item.wasteKg, displayUnit),
      Tracked: toDisplayWeight(item.activeKg, displayUnit),
    }));
  }, [reports, displayUnit]);

  const statusData = useMemo(() => {
    const byStatus = new Map<WasteStatus, { count: number; weightKg: number }>();

    for (const report of reports) {
      const entry = byStatus.get(report.status) || { count: 0, weightKg: 0 };
      entry.count += 1;
      entry.weightKg += convertToKg(report.quantity, report.unit);
      byStatus.set(report.status, entry);
    }

    const totalWeightKg = Array.from(byStatus.values()).reduce((sum, v) => sum + v.weightKg, 0);

    return Array.from(byStatus.entries())
      .sort((a, b) => b[1].weightKg - a[1].weightKg)
      .map(([status, vals]) => {
        const displayVal = toDisplayWeight(vals.weightKg, displayUnit);
        const pct = totalWeightKg > 0 ? Math.round((vals.weightKg / totalWeightKg) * 100) : 0;
        return {
          name: status,
          value: displayVal > 0 ? displayVal : vals.count,
          weight: displayVal,
          count: vals.count,
          pct,
          color: STATUS_COLORS[status] || '#64748B',
          bgClass: STATUS_BG_CLASSES[status] || 'bg-slate-500',
        };
      });
  }, [reports, displayUnit]);

  const hasTrackedSeries = useMemo(
    () => trendData.some((d) => d.Tracked > 0) || categoryData.some((d) => d.Tracked > 0),
    [trendData, categoryData]
  );

  return (
    <section
      aria-label="Report visual analytics"
      className="bg-white dark:bg-zinc-900 rounded-2xl p-4 sm:p-5 border border-zinc-200/80 dark:border-zinc-800 space-y-4"
    >
      {/* Header + Segmented View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
            Visual Overview
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {chartMode === 'trend' && `Food saved vs. waste by date (${unitLabel})`}
            {chartMode === 'category' && `Weight breakdown by food category (${unitLabel})`}
            {chartMode === 'term' && `Short-term vs. long-term shelf life (${unitLabel})`}
            {chartMode === 'status' && `Distribution across food statuses (${unitLabel})`}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chart view"
          className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/90 shrink-0"
        >
          {(
            [
              { id: 'trend', label: 'Trend' },
              { id: 'category', label: 'Category' },
              { id: 'term', label: 'Shelf Life' },
              { id: 'status', label: 'Status' },
            ] as const
          ).map((tab) => {
            const active = chartMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setChartMode(tab.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty Chart State */}
      {reports.length === 0 ? (
        <div className="py-10 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-1.5">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
            <BarChart3 className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            No chart data for this view
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Log a food item or clear active filters to visualize your report trends.
          </p>
        </div>
      ) : (
        <>
          {/* Trend Chart */}
          {chartMode === 'trend' && (
            <div className="space-y-3">
              <div className="h-[220px] sm:h-[250px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={trendData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    barGap={4}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(161, 161, 170, 0.22)"
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                      width={44}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(161, 161, 170, 0.12)' }}
                      content={<ChartTooltip unitLabel={unitLabel} />}
                    />
                    <Bar
                      dataKey="Saved"
                      name="Saved"
                      fill="#059669"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="Waste"
                      name="Waste"
                      fill="#E11D48"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                    {hasTrackedSeries && (
                      <Bar
                        dataKey="Tracked"
                        name="Active"
                        fill="#D97706"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={28}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Saved (Consumed / Donated)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                  Food Waste
                </span>
                {hasTrackedSeries && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" />
                    Active (Before Expiry)
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Category Chart */}
          {chartMode === 'category' && (
            <div className="space-y-3">
              <div className="h-[240px] sm:h-[260px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="rgba(161, 161, 170, 0.22)"
                    />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="category"
                      tick={{ fontSize: 12, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                      width={78}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(161, 161, 170, 0.12)' }}
                      content={<ChartTooltip unitLabel={unitLabel} />}
                    />
                    <Bar
                      dataKey="Saved"
                      name="Saved"
                      stackId="cat"
                      fill="#059669"
                      radius={[0, 4, 4, 0]}
                      barSize={20}
                    />
                    <Bar
                      dataKey="Waste"
                      name="Waste"
                      stackId="cat"
                      fill="#E11D48"
                      radius={[0, 4, 4, 0]}
                      barSize={20}
                    />
                    {hasTrackedSeries && (
                      <Bar
                        dataKey="Tracked"
                        name="Active"
                        stackId="cat"
                        fill="#D97706"
                        radius={[0, 4, 4, 0]}
                        barSize={20}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Saved
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                  Food Waste
                </span>
                {hasTrackedSeries && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" />
                    Active
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Short-Term vs Long-Term Chart */}
          {chartMode === 'term' && (
            <div className="space-y-3">
              <div className="h-[220px] sm:h-[240px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={termData}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    barGap={6}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(161, 161, 170, 0.22)"
                    />
                    <XAxis
                      dataKey="term"
                      tick={{ fontSize: 12, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                      width={44}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(161, 161, 170, 0.12)' }}
                      content={<ChartTooltip unitLabel={unitLabel} />}
                    />
                    <Bar
                      dataKey="Saved"
                      name="Saved"
                      fill="#059669"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="Waste"
                      name="Waste"
                      fill="#E11D48"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                    {hasTrackedSeries && (
                      <Bar
                        dataKey="Tracked"
                        name="Active"
                        fill="#D97706"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Saved
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                  Food Waste
                </span>
                {hasTrackedSeries && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" />
                    Active
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Status Donut + Tabular Breakdown */}
          {chartMode === 'status' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-[200px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {statusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip unitLabel={unitLabel} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {statusData.map((item) => (
                  <div
                    key={item.name}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${item.bgClass}`} />
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                        {item.name}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                        ({item.count})
                      </span>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {item.weight.toFixed(1)} {unitLabel}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 ml-1.5">{item.pct}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
