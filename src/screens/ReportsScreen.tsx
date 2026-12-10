import React, { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Search, ShieldAlert, X } from 'lucide-react';
import {
  DonationOffer,
  DonationOfferStatus,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  TimeFilter,
  WasteStatus,
} from '../model/types';
import {
  calculateDashboardStats,
  filterReportsByTime,
  formatWeight,
  getFoodFreshness,
} from '../data/repository';
import { ReportCard } from '../components/ReportCard';
import { ReportsAnalyticsChart } from '../components/ReportsAnalyticsChart';

interface ReportsScreenProps {
  reports: FoodWasteReport[];
  donations: DonationOffer[];
  displayUnit: 'kg' | 'lbs';
  onSelectReport: (report: FoodWasteReport) => void;
  onMarkConsumed: (reportId: string) => void;
  onDonateReport: (report: FoodWasteReport) => void;
  onOpenAddReport: () => void;
}

const TIME_FILTERS: TimeFilter[] = [
  TimeFilter.ALL,
  TimeFilter.TODAY,
  TimeFilter.THIS_WEEK,
  TimeFilter.THIS_MONTH,
];

type FreshnessFilter = 'All' | FreshnessStatus | 'Donated' | 'Consumed';

const FRESHNESS_FILTERS: FreshnessFilter[] = [
  'All',
  FreshnessStatus.FRESH,
  FreshnessStatus.EXPIRING_SOON,
  FreshnessStatus.EXPIRED,
  'Donated',
  'Consumed',
];

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  reports,
  donations,
  displayUnit,
  onSelectReport,
  onMarkConsumed,
  onDonateReport,
  onOpenAddReport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>(TimeFilter.ALL);
  const [termFilter, setTermFilter] = useState<'all' | FoodTerm>('all');
  const [freshnessFilter, setFreshnessFilter] = useState<FreshnessFilter>('All');

  const donationByReportId = useMemo(() => {
    const map = new Map<string, DonationOffer>();
    for (const d of donations) {
      if (d.status === DonationOfferStatus.CANCELLED) continue;
      if (!map.has(d.reportId)) {
        map.set(d.reportId, d);
      }
    }
    return map;
  }, [donations]);

  const filteredReports = useMemo(() => {
    const byTime = filterReportsByTime(reports, timeFilter);
    const q = searchQuery.trim().toLowerCase();

    return byTime.filter((item) => {
      if (termFilter !== 'all' && item.foodTerm !== termFilter) return false;

      const linkedDonation = donationByReportId.get(item.id);
      const freshness = getFoodFreshness(item);
      const isDonated =
        item.status === WasteStatus.DONATED ||
        linkedDonation?.status === DonationOfferStatus.PICKED_UP;
      const isConsumed = item.status === WasteStatus.CONSUMED;
      const isExpired =
        !isDonated &&
        !isConsumed &&
        (item.status === WasteStatus.WASTED || freshness?.status === FreshnessStatus.EXPIRED);

      if (freshnessFilter === 'Donated' && !isDonated) return false;
      if (freshnessFilter === 'Consumed' && !isConsumed) return false;
      if (freshnessFilter === FreshnessStatus.EXPIRED && !isExpired) return false;
      if (
        freshnessFilter === FreshnessStatus.EXPIRING_SOON &&
        (isDonated || isConsumed || isExpired || freshness?.status !== FreshnessStatus.EXPIRING_SOON)
      ) {
        return false;
      }
      if (
        freshnessFilter === FreshnessStatus.FRESH &&
        (isDonated || isConsumed || isExpired || freshness?.status !== FreshnessStatus.FRESH)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        item.foodName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.preparedTime || '').toLowerCase().includes(q) ||
        (linkedDonation?.pickupLocation || '').toLowerCase().includes(q) ||
        (linkedDonation?.contactPhone || '').toLowerCase().includes(q)
      );
    });
  }, [reports, timeFilter, termFilter, freshnessFilter, searchQuery, donationByReportId]);

  // Separate Expiring Soon, Active/Fresh/Resolved, and Expired items cleanly
  const { expiringSoonList, activeList, expiredList } = useMemo(() => {
    const soon: FoodWasteReport[] = [];
    const active: FoodWasteReport[] = [];
    const expired: FoodWasteReport[] = [];

    for (const item of filteredReports) {
      const linkedDonation = donationByReportId.get(item.id);
      const isResolved =
        item.status === WasteStatus.DONATED ||
        item.status === WasteStatus.CONSUMED ||
        item.status === WasteStatus.COMPLETED ||
        item.status === WasteStatus.RECYCLED ||
        linkedDonation?.status === DonationOfferStatus.PICKED_UP;

      const freshness = getFoodFreshness(item);

      if (!isResolved && (item.status === WasteStatus.WASTED || freshness?.status === FreshnessStatus.EXPIRED)) {
        expired.push(item);
      } else if (!isResolved && freshness?.status === FreshnessStatus.EXPIRING_SOON) {
        soon.push(item);
      } else {
        active.push(item);
      }
    }

    return { expiringSoonList: soon, activeList: active, expiredList: expired };
  }, [filteredReports, donationByReportId]);

  const stats = useMemo(
    () => calculateDashboardStats(filteredReports),
    [filteredReports]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    timeFilter !== TimeFilter.ALL ||
    termFilter !== 'all' ||
    freshnessFilter !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setTimeFilter(TimeFilter.ALL);
    setTermFilter('all');
    setFreshnessFilter('All');
  };

  return (
    <div className="space-y-5">
      <header className="pt-1 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Reports &amp; History
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
            Track short-term &amp; long-term food, expiry status, and graphical summaries.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddReport}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Food
        </button>
      </header>

      {/* Top Statistics Strip */}
      <section
        aria-label="Personal report totals"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3"
      >
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Active Tracked
          </div>
          <div className="font-display text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1 truncate">
            {stats.activeTrackedCount}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Expiring Soon
          </div>
          <div className="font-display text-lg sm:text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1 truncate">
            {stats.expiringSoonCount}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Expired
          </div>
          <div className="font-display text-lg sm:text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums mt-1 truncate">
            {stats.expiredCount}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Saved Weight
          </div>
          <div className="font-display text-lg sm:text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums mt-1 truncate">
            {formatWeight(stats.totalSavedKg, displayUnit)}
          </div>
        </div>
      </section>

      {/* Graphical Report Analytics */}
      <ReportsAnalyticsChart reports={filteredReports} displayUnit={displayUnit} />

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by food name, category, or destination..."
          aria-label="Search reports"
          className="w-full h-12 pl-11 pr-11 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Time Filter + Shelf-Life Term Filter + Freshness/Status Filter */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/80">
          {TIME_FILTERS.map((tf) => {
            const active = timeFilter === tf;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeFilter(tf)}
                className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/80">
          {(
            [
              { value: 'all', label: 'All Food Types' },
              { value: FoodTerm.SHORT_TERM, label: 'Short-Term' },
              { value: FoodTerm.LONG_TERM, label: 'Long-Term' },
            ] as const
          ).map((opt) => {
            const active = termFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTermFilter(opt.value)}
                className={`min-h-[36px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Freshness & Status Filter Bar */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {FRESHNESS_FILTERS.map((st) => {
            const active = freshnessFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFreshnessFilter(st)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-emerald-700 border-emerald-700 text-white dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {st === 'All' ? 'All Statuses' : st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Result Count */}
      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span className="tabular-nums">
          Showing {filteredReports.length} {filteredReports.length === 1 ? 'entry' : 'entries'}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline py-1"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Grouped Reports List: Expiring Soon, Active/Fresh, Expired (Separate) */}
      {filteredReports.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-8 border border-zinc-200/80 dark:border-zinc-800 text-center space-y-2">
          <p className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
            No matching entries found
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {hasActiveFilters
              ? 'Try adjusting your search keywords, date range, food type, or status filter.'
              : 'Add your first food entry to see it listed here.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Expiring Soon Highlighted Group */}
          {expiringSoonList.length > 0 && (
            <section aria-labelledby="reports-expiring-soon" className="space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h2
                  id="reports-expiring-soon"
                  className="font-display text-sm font-bold text-amber-900 dark:text-amber-300"
                >
                  Expiring Soon ({expiringSoonList.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {expiringSoonList.map((report) => (
                  <ReportCard
                    key={report.id}
                    report={report}
                    donation={donationByReportId.get(report.id)}
                    onSelect={onSelectReport}
                    onMarkConsumed={onMarkConsumed}
                    onDonate={onDonateReport}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Fresh & Completed / Donated Group */}
          {activeList.length > 0 && (
            <section aria-labelledby="reports-fresh-active" className="space-y-3">
              {(expiringSoonList.length > 0 || expiredList.length > 0) && (
                <h2
                  id="reports-fresh-active"
                  className="font-display text-sm font-bold text-zinc-800 dark:text-zinc-200"
                >
                  Fresh &amp; Tracked ({activeList.length})
                </h2>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeList.map((report) => (
                  <ReportCard
                    key={report.id}
                    report={report}
                    donation={donationByReportId.get(report.id)}
                    onSelect={onSelectReport}
                    onMarkConsumed={onMarkConsumed}
                    onDonate={onDonateReport}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Separate Expired Food Group */}
          {expiredList.length > 0 && (
            <section aria-labelledby="reports-expired-group" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <h2
                    id="reports-expired-group"
                    className="font-display text-sm font-bold text-rose-800 dark:text-rose-300"
                  >
                    Expired Food ({expiredList.length})
                  </h2>
                </div>
                <span className="text-xs text-rose-700/80 dark:text-rose-400/80">
                  Separated for food safety
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {expiredList.map((report) => (
                  <ReportCard
                    key={report.id}
                    report={report}
                    onSelect={onSelectReport}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
