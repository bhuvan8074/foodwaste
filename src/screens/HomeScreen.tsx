import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  HeartHandshake,
  Leaf,
  Plus,
  ShieldAlert,
  Sprout,
} from 'lucide-react';
import {
  DashboardStats,
  DonationOffer,
  DonationOfferStatus,
  DonationTrackingStatus,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  User,
  WasteStatus,
} from '../model/types';
import {
  formatCalendarDate,
  formatQuantity,
  formatShortTermSummary,
  formatWeight,
  getFoodFreshness,
  getFoodTermLabel,
} from '../data/repository';
import { DashboardCard } from '../components/DashboardCard';
import { ReportCard } from '../components/ReportCard';

interface HomeScreenProps {
  user: User;
  stats: DashboardStats;
  recentReports: FoodWasteReport[];
  donations: DonationOffer[];
  displayUnit: 'kg' | 'lbs';
  onOpenAddReport: () => void;
  onOpenAllReports: () => void;
  onOpenDonations: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onSelectReport: (report: FoodWasteReport) => void;
  onMarkConsumed: (reportId: string) => void;
  onDonateReport: (report: FoodWasteReport) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  user,
  stats,
  recentReports,
  donations,
  displayUnit,
  onOpenAddReport,
  onOpenAllReports,
  onOpenDonations,
  onOpenNotifications,
  onOpenProfile,
  onSelectReport,
  onMarkConsumed,
  onDonateReport,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const firstName = user.name.split(' ')[0] || 'there';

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

  const activeDonations = useMemo(
    () => donations.filter((d) => d.status !== DonationOfferStatus.CANCELLED),
    [donations]
  );

  const donatedCompletedCount = useMemo(
    () => activeDonations.filter((d) => d.status === DonationOfferStatus.PICKED_UP).length,
    [activeDonations]
  );

  // Clearly highlight Expiring Soon food items
  const expiringSoonItems = useMemo(() => {
    return recentReports
      .filter((r) => {
        const linkedDonation = donationByReportId.get(r.id);
        if (linkedDonation && linkedDonation.status === DonationOfferStatus.PICKED_UP) return false;
        if (
          r.status === WasteStatus.COMPLETED ||
          r.status === WasteStatus.DONATED ||
          r.status === WasteStatus.RECYCLED ||
          r.status === WasteStatus.CONSUMED ||
          r.status === WasteStatus.WASTED
        ) {
          return false;
        }
        return true;
      })
      .map((report) => ({ report, freshness: getFoodFreshness(report) }))
      .filter(
        (
          entry
        ): entry is {
          report: FoodWasteReport;
          freshness: NonNullable<ReturnType<typeof getFoodFreshness>>;
        } => entry.freshness !== null && entry.freshness.status === FreshnessStatus.EXPIRING_SOON
      )
      .sort((a, b) => a.freshness.hoursLeft - b.freshness.hoursLeft);
  }, [recentReports, donationByReportId]);

  // Show Expired food separately
  const expiredItems = useMemo(() => {
    return recentReports.filter((r) => {
      const linkedDonation = donationByReportId.get(r.id);
      if (linkedDonation && linkedDonation.status === DonationOfferStatus.PICKED_UP) return false;
      if (
        r.status === WasteStatus.COMPLETED ||
        r.status === WasteStatus.DONATED ||
        r.status === WasteStatus.RECYCLED ||
        r.status === WasteStatus.CONSUMED
      ) {
        return false;
      }
      const freshness = getFoodFreshness(r);
      return r.status === WasteStatus.WASTED || freshness?.status === FreshnessStatus.EXPIRED;
    });
  }, [recentReports, donationByReportId]);

  // Active & non-expired recent items
  const activeRecentReports = useMemo(() => {
    const expiredIds = new Set(expiredItems.map((r) => r.id));
    return recentReports.filter((r) => !expiredIds.has(r.id));
  }, [recentReports, expiredItems]);

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <header className="flex items-center justify-between gap-4 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-semibold mb-1">
            <Sprout className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Food Provider · {user.organizationName || user.location}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
            Track short-term &amp; long-term food, get expiry reminders, and donate safe surplus.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open profile"
          className="w-12 h-12 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-emerald-50 dark:bg-emerald-950/60 shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          {user.avatarUrl && !avatarFailed ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="font-display font-bold text-sm text-emerald-800 dark:text-emerald-300">
              {user.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </span>
          )}
        </button>
      </header>

      {/* Summary KPI Grid: 4 Metrics */}
      <section aria-label="Dashboard summary">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <DashboardCard
            title="Active Tracked"
            value={String(stats.activeTrackedCount)}
            subtitle={`${stats.shortTermCount} short · ${stats.longTermCount} long`}
            icon={Clock}
            tone="emerald"
            onClick={onOpenAllReports}
          />
          <DashboardCard
            title="Expiring Soon"
            value={String(stats.expiringSoonCount)}
            subtitle="Needs attention soon"
            icon={AlertTriangle}
            tone="amber"
            onClick={onOpenNotifications}
          />
          <DashboardCard
            title="Donations"
            value={String(activeDonations.length)}
            subtitle={
              donatedCompletedCount > 0
                ? `${donatedCompletedCount} donated · ${activeDonations.length - donatedCompletedCount} requested`
                : 'Open Donation section'
            }
            icon={HeartHandshake}
            tone="sky"
            onClick={onOpenDonations}
          />
          <DashboardCard
            title="Food Saved"
            value={formatWeight(stats.totalSavedKg, displayUnit)}
            subtitle={
              stats.expiredCount > 0
                ? `${stats.expiredCount} expired ${stats.expiredCount === 1 ? 'item' : 'items'}`
                : 'Zero expired items'
            }
            icon={Leaf}
            tone="slate"
            onClick={onOpenAllReports}
          />
        </div>
      </section>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onOpenAddReport}
          className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-display font-semibold text-sm sm:text-[15px] flex items-center justify-center gap-2 shadow-sm shadow-emerald-900/15 transition-all"
        >
          <Plus className="w-5 h-5" strokeWidth={2.5} />
          <span>Add Food Entry</span>
        </button>

        <button
          type="button"
          onClick={onOpenDonations}
          className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-sky-700 hover:bg-sky-800 active:scale-[0.99] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-display font-semibold text-sm sm:text-[15px] flex items-center justify-center gap-2 shadow-sm shadow-sky-900/15 transition-all"
        >
          <HeartHandshake className="w-5 h-5" strokeWidth={2.3} />
          <span>Go to Donation</span>
        </button>
      </div>

      {/* Highlighted Section: Expiring Soon */}
      {expiringSoonItems.length > 0 && (
        <section
          aria-labelledby="expiring-soon-heading"
          className="bg-amber-50/75 dark:bg-amber-950/30 rounded-2xl p-4 border border-amber-300/90 dark:border-amber-800/80 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <h2
                id="expiring-soon-heading"
                className="font-display text-sm font-bold text-amber-950 dark:text-amber-100 truncate"
              >
                Expiring Soon ({expiringSoonItems.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenNotifications}
              className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0 min-h-[36px] px-1"
            >
              View reminders
            </button>
          </div>

          <div className="divide-y divide-amber-200/70 dark:divide-amber-900/60">
            {expiringSoonItems.slice(0, 4).map(({ report, freshness }) => {
              const linkedDonation = donationByReportId.get(report.id);
              const isShortTerm = report.foodTerm === FoodTerm.SHORT_TERM;
              return (
                <div
                  key={report.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onSelectReport(report)}
                    className="min-w-0 flex-1 text-left hover:opacity-80 transition-opacity"
                  >
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {report.foodName}
                    </div>
                    <div className="text-xs text-zinc-600 dark:text-zinc-400 truncate tabular-nums">
                      {getFoodTermLabel(report.foodTerm)} ·{' '}
                      {isShortTerm
                        ? formatShortTermSummary(report.preparedTime, report.preparedDate)
                        : report.expiryDate
                          ? `Exp ${formatCalendarDate(report.expiryDate)}`
                          : report.category}{' '}
                      ·{' '}
                      <span className="font-bold text-amber-800 dark:text-amber-300">
                        {freshness.label}
                      </span>
                    </div>
                  </button>
                  {!linkedDonation && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDonateReport(report)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        Donate Food
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkConsumed(report.id)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        Consumed
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Live Donation Activity Summary */}
      {activeDonations.length > 0 && (
        <section
          aria-labelledby="donations-summary-heading"
          className="bg-white dark:bg-zinc-900 rounded-2xl p-4 border border-sky-200/90 dark:border-sky-900/70 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <HeartHandshake className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
              <h2
                id="donations-summary-heading"
                className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50 truncate"
              >
                Donation Tracking ({activeDonations.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenDonations}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 min-h-[36px] px-1"
            >
              Open Donation
            </button>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {activeDonations.slice(0, 3).map((d) => {
              const linkedReport = recentReports.find((r) => r.id === d.reportId);
              const isAccepted = d.status === DonationOfferStatus.CLAIMED;
              const isPickedUp = d.status === DonationOfferStatus.PICKED_UP;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => (linkedReport ? onSelectReport(linkedReport) : onOpenDonations())}
                  className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {d.foodName}
                      {d.foodTerm === FoodTerm.LONG_TERM && d.quantity > 0
                        ? ` · ${formatQuantity(d.quantity, d.unit)}`
                        : ''}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {isAccepted && d.ashramName
                        ? `Accepted by ${d.ashramName}${d.acceptorPhone ? ` · ${d.acceptorPhone}` : ''}`
                        : isPickedUp && d.ashramName
                          ? `Picked up by ${d.ashramName}`
                          : `${d.pickupLocation}${d.contactPhone ? ` · ${d.contactPhone}` : ''}`}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                      isPickedUp
                        ? 'text-sky-700 dark:text-sky-400'
                        : isAccepted
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {isPickedUp
                      ? 'Picked Up'
                      : isAccepted
                        ? 'Accepted · Mark Pickup'
                        : DonationTrackingStatus.REQUESTED}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Tracked Food */}
      <section aria-labelledby="recent-activity-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="recent-activity-heading"
            className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50"
          >
            Tracked Food
          </h2>
          <button
            type="button"
            onClick={onOpenAllReports}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 min-h-[40px] px-2 -mr-2"
          >
            <span>View all</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {activeRecentReports.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl p-8 border border-zinc-200/80 dark:border-zinc-800 text-center">
            <p className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
              No active tracked food yet
            </p>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Add short-term or long-term food to monitor freshness and receive automatic expiry
              reminders.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeRecentReports.slice(0, 6).map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                donation={donationByReportId.get(report.id)}
                onSelect={onSelectReport}
                onMarkConsumed={onMarkConsumed}
                onDonate={onDonateReport}
                compact
              />
            ))}
          </div>
        )}
      </section>

      {/* Separate Section: Expired Food */}
      {expiredItems.length > 0 && (
        <section aria-labelledby="expired-food-home-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <h2
                id="expired-food-home-heading"
                className="font-display text-base font-bold text-rose-800 dark:text-rose-300"
              >
                Expired Food ({expiredItems.length})
              </h2>
            </div>
            <span className="text-xs text-rose-700/80 dark:text-rose-400/80">
              Cannot be donated
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {expiredItems.slice(0, 4).map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                onSelect={onSelectReport}
                compact
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
