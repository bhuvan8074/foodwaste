import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Loader2,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DonationOffer,
  DonationOfferStatus,
  DonationTrackingStatus,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  WasteStatus,
} from '../model/types';
import {
  formatCalendarDate,
  formatQuantity,
  formatRelativeTimestamp,
  formatShortTermSummary,
  getFoodFreshness,
  getFoodTermLabel,
  isReportEligibleForDonation,
} from '../data/repository';
import { getCategoryIcon } from '../components/ReportCard';

export interface DonationConfirmationInfo {
  foodName: string;
  pickupLocation: string;
  contactPhone: string;
}

interface DonationScreenProps {
  reports: FoodWasteReport[];
  donations: DonationOffer[];
  confirmation?: DonationConfirmationInfo | null;
  onDismissConfirmation?: () => void;
  onDonateReport: (report: FoodWasteReport) => void;
  onMarkDonated: (donation: DonationOffer) => Promise<void>;
  onCancelDonation: (donation: DonationOffer) => Promise<void>;
  onSelectReport: (report: FoodWasteReport) => void;
  onOpenAddFood: () => void;
}

type DonationTab = 'all' | 'available' | 'requested' | 'donated';

export const DonationScreen: React.FC<DonationScreenProps> = ({
  reports,
  donations,
  confirmation,
  onDismissConfirmation,
  onDonateReport,
  onMarkDonated,
  onCancelDonation,
  onSelectReport,
  onOpenAddFood,
}) => {
  const [activeTab, setActiveTab] = useState<DonationTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeDonationByReportId = useMemo(() => {
    const map = new Map<string, DonationOffer>();
    for (const d of donations) {
      if (d.status === DonationOfferStatus.CANCELLED) continue;
      if (!map.has(d.reportId)) {
        map.set(d.reportId, d);
      }
    }
    return map;
  }, [donations]);

  const reportById = useMemo(() => {
    const map = new Map<string, FoodWasteReport>();
    for (const r of reports) {
      map.set(r.id, r);
    }
    return map;
  }, [reports]);

  // 1. Eligible unexpired food items from food tracking database ("Available for Donation")
  const availableFoodItems = useMemo(() => {
    return reports
      .filter((r) => isReportEligibleForDonation(r, activeDonationByReportId.get(r.id)))
      .map((report) => ({ report, freshness: getFoodFreshness(report) }))
      .sort((a, b) => {
        const aSoon = a.freshness?.status === FreshnessStatus.EXPIRING_SOON ? 0 : 1;
        const bSoon = b.freshness?.status === FreshnessStatus.EXPIRING_SOON ? 0 : 1;
        if (aSoon !== bSoon) return aSoon - bSoon;
        return (a.freshness?.hoursLeft ?? 99999) - (b.freshness?.hoursLeft ?? 99999);
      });
  }, [reports, activeDonationByReportId]);

  // 2. Expired / unsafe items (strictly excluded from donation selection)
  const ineligibleExpiredItems = useMemo(() => {
    return reports.filter((r) => {
      if (activeDonationByReportId.has(r.id)) return false;
      if (
        r.status === WasteStatus.DONATED ||
        r.status === WasteStatus.CONSUMED ||
        r.status === WasteStatus.COMPLETED ||
        r.status === WasteStatus.RECYCLED
      ) {
        return false;
      }
      const freshness = getFoodFreshness(r);
      return r.status === WasteStatus.WASTED || freshness?.status === FreshnessStatus.EXPIRED;
    });
  }, [reports, activeDonationByReportId]);

  // 3. Donation Requested items (linked to original food records)
  const requestedDonations = useMemo(
    () =>
      donations.filter(
        (d) =>
          d.status === DonationOfferStatus.AVAILABLE ||
          d.status === DonationOfferStatus.CLAIMED
      ),
    [donations]
  );

  // 4. Completed Donated items
  const completedDonations = useMemo(
    () => donations.filter((d) => d.status === DonationOfferStatus.PICKED_UP),
    [donations]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAvailable = useMemo(() => {
    if (!normalizedQuery) return availableFoodItems;
    return availableFoodItems.filter(
      ({ report }) =>
        report.foodName.toLowerCase().includes(normalizedQuery) ||
        report.category.toLowerCase().includes(normalizedQuery)
    );
  }, [availableFoodItems, normalizedQuery]);

  const filteredRequested = useMemo(() => {
    if (!normalizedQuery) return requestedDonations;
    return requestedDonations.filter(
      (d) =>
        d.foodName.toLowerCase().includes(normalizedQuery) ||
        d.category.toLowerCase().includes(normalizedQuery) ||
        d.pickupLocation.toLowerCase().includes(normalizedQuery) ||
        d.contactPhone.toLowerCase().includes(normalizedQuery) ||
        (d.ashramName || '').toLowerCase().includes(normalizedQuery) ||
        (d.acceptorContactName || '').toLowerCase().includes(normalizedQuery) ||
        (d.acceptorPhone || '').toLowerCase().includes(normalizedQuery) ||
        (d.acceptorLocation || '').toLowerCase().includes(normalizedQuery)
    );
  }, [requestedDonations, normalizedQuery]);

  const filteredCompleted = useMemo(() => {
    if (!normalizedQuery) return completedDonations;
    return completedDonations.filter(
      (d) =>
        d.foodName.toLowerCase().includes(normalizedQuery) ||
        d.category.toLowerCase().includes(normalizedQuery) ||
        d.pickupLocation.toLowerCase().includes(normalizedQuery) ||
        d.contactPhone.toLowerCase().includes(normalizedQuery) ||
        (d.ashramName || '').toLowerCase().includes(normalizedQuery) ||
        (d.acceptorPhone || '').toLowerCase().includes(normalizedQuery)
    );
  }, [completedDonations, normalizedQuery]);

  const runDonationAction = async (donationId: string, fn: () => Promise<void>) => {
    setBusyId(donationId);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const showAvailableSection = activeTab === 'all' || activeTab === 'available';
  const showRequestedSection = activeTab === 'all' || activeTab === 'requested';
  const showDonatedSection = activeTab === 'all' || activeTab === 'donated';

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="pt-1 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Donation
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
            Select fresh tracked food to donate with your pickup address and contact number.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddFood}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Food
        </button>
      </header>

      {/* Successful Donation Confirmation Banner */}
      {confirmation && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 space-y-2"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-emerald-950 dark:text-emerald-100">
                  Donation submitted for {confirmation.foodName}
                </p>
                <div className="mt-1.5 space-y-1 text-xs text-emerald-900/90 dark:text-emerald-200/90">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
                    <span>
                      <strong>Pickup Address:</strong> {confirmation.pickupLocation}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <span className="tabular-nums">
                      <strong>Contact Number:</strong> {confirmation.contactPhone}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            {onDismissConfirmation && (
              <button
                type="button"
                onClick={onDismissConfirmation}
                aria-label="Dismiss confirmation"
                className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3 Donation Status KPIs */}
      <section aria-label="Donation status summary" className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('available')}
          className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800 text-left hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
        >
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Available
          </div>
          <div className="font-display text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
            {availableFoodItems.length}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
            Ready to donate
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('requested')}
          className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800 text-left hover:border-amber-400 dark:hover:border-amber-700 transition-colors"
        >
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Requested
          </div>
          <div className="font-display text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-1">
            {requestedDonations.length}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
            Pending handover
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('donated')}
          className="bg-white dark:bg-zinc-900 rounded-2xl p-3.5 border border-zinc-200/80 dark:border-zinc-800 text-left hover:border-sky-400 dark:hover:border-sky-700 transition-colors"
        >
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
            Donated
          </div>
          <div className="font-display text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums mt-1">
            {completedDonations.length}
          </div>
          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
            Delivered
          </div>
        </button>
      </section>

      {/* Search + Tab Switcher */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search food name, category, pickup address, or phone..."
            aria-label="Search donations"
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

        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/80">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'available', label: 'Available' },
              { id: 'requested', label: 'Requested' },
              { id: 'donated', label: 'Donated' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate ${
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

      {/* SECTION 1: Available for Donation (Real Food Tracking Records) */}
      {showAvailableSection && (
        <section aria-labelledby="available-donation-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="available-donation-heading"
              className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50"
            >
              Available for Donation ({filteredAvailable.length})
            </h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Fresh &amp; safe items only
            </span>
          </div>

          {filteredAvailable.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 border border-zinc-200/80 dark:border-zinc-800 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
                <Package className="w-5 h-5" />
              </div>
              <p className="font-display font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                No food items currently available for donation
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                Add fresh short-term or long-term food entries first. Eligible unexpired food will
                appear here automatically so you can donate it.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredAvailable.map(({ report, freshness }) => {
                const CategoryIcon = getCategoryIcon(report.category);
                const isShortTerm = report.foodTerm === FoodTerm.SHORT_TERM;
                const isSoon = freshness?.status === FreshnessStatus.EXPIRING_SOON;

                return (
                  <article
                    key={report.id}
                    className={`bg-white dark:bg-zinc-900 rounded-2xl border overflow-hidden flex flex-col justify-between ${
                      isSoon
                        ? 'border-amber-300 dark:border-amber-800/80'
                        : 'border-zinc-200/80 dark:border-zinc-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectReport(report)}
                      className="w-full text-left p-4 flex items-start gap-3.5 hover:opacity-95 transition-opacity"
                    >
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                        {report.imageUrl ? (
                          <img
                            src={report.imageUrl}
                            alt={report.foodName}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-50 to-zinc-100 dark:from-emerald-950/50 dark:to-zinc-800 text-emerald-700 dark:text-emerald-400">
                            <CategoryIcon className="w-6 h-6" strokeWidth={1.9} />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display font-bold text-[15px] text-zinc-900 dark:text-zinc-50 truncate">
                            {report.foodName}
                          </h3>
                          {!isShortTerm && report.quantity > 0 && (
                            <span className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap shrink-0">
                              {formatQuantity(report.quantity, report.unit)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">
                            {getFoodTermLabel(report.foodTerm)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{report.category}</span>
                        </div>

                        {/* Short-Term Prepared Details OR Long-Term Expiry Details */}
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5">
                          {isShortTerm ? (
                            <span>
                              {formatShortTermSummary(report.preparedTime, report.preparedDate)}
                            </span>
                          ) : (
                            <span className="tabular-nums">
                              {report.expiryDate
                                ? `Expires ${formatCalendarDate(report.expiryDate)}`
                                : 'Stored item'}
                            </span>
                          )}
                        </div>

                        {/* Freshness Status + Donation Status */}
                        <div className="flex items-center justify-between gap-2 mt-2">
                          {freshness && (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                                isSoon
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {isSoon ? (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>
                                {freshness.status} · {freshness.shortLabel}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="px-4 py-3 bg-zinc-50/75 dark:bg-zinc-950/50 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        {DonationTrackingStatus.AVAILABLE}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDonateReport(report)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <HeartHandshake className="w-4 h-4 shrink-0" />
                        Donate Food
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: Donation Requested */}
      {showRequestedSection && (requestedDonations.length > 0 || activeTab === 'requested') && (
        <section aria-labelledby="requested-donations-heading" className="space-y-3">
          <h2
            id="requested-donations-heading"
            className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50"
          >
            Donation Requested ({filteredRequested.length})
          </h2>

          {filteredRequested.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 border border-zinc-200/80 dark:border-zinc-800 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No active donation requests right now.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredRequested.map((donation) => {
                const isShortTerm = donation.foodTerm === FoodTerm.SHORT_TERM;
                const linkedReport = reportById.get(donation.reportId);
                const isBusy = busyId === donation.id;
                const isAccepted = donation.status === DonationOfferStatus.CLAIMED;
                const CategoryIcon = getCategoryIcon(donation.category);

                return (
                  <article
                    key={donation.id}
                    className={`bg-white dark:bg-zinc-900 rounded-2xl border overflow-hidden flex flex-col justify-between ${
                      isAccepted
                        ? 'border-emerald-300 dark:border-emerald-800'
                        : 'border-amber-200/90 dark:border-amber-900/70'
                    }`}
                  >
                    <div
                      onClick={() => linkedReport && onSelectReport(linkedReport)}
                      className={`p-4 space-y-2.5 ${linkedReport ? 'cursor-pointer' : ''}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                          {donation.imageUrl ? (
                            <img
                              src={donation.imageUrl}
                              alt={donation.foodName}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <CategoryIcon className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display font-bold text-[15px] text-zinc-900 dark:text-zinc-50 truncate">
                              {donation.foodName}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                                isAccepted
                                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {isAccepted ? 'Accepted' : DonationTrackingStatus.REQUESTED}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                            {getFoodTermLabel(donation.foodTerm)} · {donation.category}
                            {!isShortTerm && donation.quantity > 0
                              ? ` · ${formatQuantity(donation.quantity, donation.unit)}`
                              : ''}
                          </p>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                            {isShortTerm
                              ? formatShortTermSummary(
                                  donation.preparedTime,
                                  donation.preparedDate
                                )
                              : donation.expiryDate
                                ? `Expires ${formatCalendarDate(donation.expiryDate)}`
                                : 'Stored item'}
                          </p>
                        </div>
                      </div>

                      {/* Provider Pickup Info */}
                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                        <div className="flex items-start gap-1.5 text-zinc-800 dark:text-zinc-200">
                          <MapPin className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                          <span className="break-words">
                            <span className="font-semibold text-zinc-600 dark:text-zinc-400">
                              Pickup Address:{' '}
                            </span>
                            {donation.pickupLocation}
                          </span>
                        </div>
                        {donation.contactPhone && (
                          <div className="flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                            <span className="font-semibold text-zinc-600 dark:text-zinc-400">
                              Your Contact:
                            </span>
                            <span className="tabular-nums font-medium text-zinc-800 dark:text-zinc-200">
                              {donation.contactPhone}
                            </span>
                          </div>
                        )}
                        {donation.notes && (
                          <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
                            {donation.notes}
                          </p>
                        )}
                      </div>

                      {/* Acceptor Details Box (Shown to Provider Once Accepted) */}
                      {isAccepted && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="p-3 rounded-xl bg-emerald-50/85 dark:bg-emerald-950/45 border border-emerald-200/90 dark:border-emerald-800/80 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5 font-display font-bold text-emerald-900 dark:text-emerald-200">
                            <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span>Acceptor Details</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-emerald-950 dark:text-emerald-100">
                            <Building2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span className="font-semibold truncate">
                              {donation.ashramName || 'Acceptor'}
                              {donation.acceptorContactName &&
                              donation.acceptorContactName !== donation.ashramName
                                ? ` (${donation.acceptorContactName})`
                                : ''}
                            </span>
                          </div>
                          {donation.acceptorPhone && (
                            <div className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              <a
                                href={`tel:${donation.acceptorPhone}`}
                                className="font-semibold text-emerald-800 dark:text-emerald-300 hover:underline tabular-nums"
                              >
                                {donation.acceptorPhone}
                              </a>
                            </div>
                          )}
                          {donation.acceptorLocation && (
                            <div className="flex items-start gap-1.5 text-emerald-900/90 dark:text-emerald-200/90">
                              <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span className="break-words">{donation.acceptorLocation}</span>
                            </div>
                          )}
                          {donation.acceptorNotes && (
                            <p className="text-emerald-900/80 dark:text-emerald-300/90 italic">
                              Note: {donation.acceptorNotes}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-3 bg-zinc-50/75 dark:bg-zinc-950/50 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                      {!isAccepted ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Waiting for acceptor...
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runDonationAction(donation.id, () => onCancelDonation(donation))
                            }
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold whitespace-nowrap hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                          >
                            Cancel Request
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            Ready for handover
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runDonationAction(donation.id, () => onMarkDonated(donation))
                            }
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            Mark as Picked Up
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: Donated Food History */}
      {showDonatedSection && (completedDonations.length > 0 || activeTab === 'donated') && (
        <section aria-labelledby="donated-food-heading" className="space-y-3">
          <h2
            id="donated-food-heading"
            className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50"
          >
            Donated Food ({filteredCompleted.length})
          </h2>

          {filteredCompleted.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 border border-zinc-200/80 dark:border-zinc-800 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Completed food donations will appear here once delivered or picked up.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCompleted.map((donation) => {
                const isShortTerm = donation.foodTerm === FoodTerm.SHORT_TERM;
                const linkedReport = reportById.get(donation.reportId);
                const CategoryIcon = getCategoryIcon(donation.category);

                return (
                  <article
                    key={donation.id}
                    onClick={() => linkedReport && onSelectReport(linkedReport)}
                    className={`bg-white dark:bg-zinc-900 rounded-2xl p-4 border border-sky-200/80 dark:border-sky-900/60 space-y-2.5 ${
                      linkedReport ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-800 transition-colors' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                        {donation.imageUrl ? (
                          <img
                            src={donation.imageUrl}
                            alt={donation.foodName}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <CategoryIcon className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display font-bold text-[15px] text-zinc-900 dark:text-zinc-50 truncate">
                            {donation.foodName}
                          </h3>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 text-[11px] font-semibold whitespace-nowrap shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            Picked Up
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                          {getFoodTermLabel(donation.foodTerm)} · {donation.category}
                          {!isShortTerm && donation.quantity > 0
                            ? ` · ${formatQuantity(donation.quantity, donation.unit)}`
                            : ''}
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                          {isShortTerm
                            ? formatShortTermSummary(donation.preparedTime, donation.preparedDate)
                            : donation.expiryDate
                              ? `Exp: ${formatCalendarDate(donation.expiryDate)}`
                              : 'Stored item'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5 text-xs">
                      {donation.ashramName && (
                        <div className="flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-300 font-semibold">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <UserCheck className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              Picked up by {donation.ashramName}
                              {donation.acceptorPhone ? ` · ${donation.acceptorPhone}` : ''}
                            </span>
                          </span>
                          <span className="text-zinc-500 dark:text-zinc-400 font-normal whitespace-nowrap shrink-0">
                            {formatRelativeTimestamp(donation.updatedAt)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-start gap-1.5 text-zinc-700 dark:text-zinc-300 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                          <span className="truncate">{donation.pickupLocation}</span>
                        </span>
                        {!donation.ashramName && (
                          <span className="text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                            {formatRelativeTimestamp(donation.updatedAt)}
                          </span>
                        )}
                      </div>
                      {donation.contactPhone && (
                        <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                          <Phone className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                          <span className="tabular-nums font-medium">{donation.contactPhone}</span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Safety Notice: Expired / Unsafe Items Blocked from Donation */}
      {ineligibleExpiredItems.length > 0 && showAvailableSection && (
        <section
          aria-label="Ineligible expired food items"
          className="bg-rose-50/70 dark:bg-rose-950/30 rounded-2xl p-4 border border-rose-200/80 dark:border-rose-900/60 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="font-display text-xs font-bold text-rose-900 dark:text-rose-200">
                Excluded from Donation — Expired / Unsafe ({ineligibleExpiredItems.length})
              </h3>
              <p className="text-xs text-rose-800/80 dark:text-rose-300/80 mt-0.5">
                For food safety, expired items cannot be selected for donation.
              </p>
            </div>
          </div>
          <div className="divide-y divide-rose-200/60 dark:divide-rose-900/60">
            {ineligibleExpiredItems.slice(0, 4).map((item) => {
              const freshness = getFoodFreshness(item);
              return (
                <div
                  key={item.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-rose-900 dark:text-rose-200 truncate">
                    {item.foodName} ({item.category})
                  </span>
                  <span className="font-semibold text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0">
                    {freshness?.shortLabel || 'Expired'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
