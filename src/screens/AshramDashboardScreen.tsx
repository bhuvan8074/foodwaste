import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RotateCcw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  DonationOffer,
  DonationOfferStatus,
  FoodCategory,
  FoodTerm,
  User,
} from '../model/types';
import {
  convertToKg,
  formatCalendarDate,
  formatQuantity,
  formatRelativeTimestamp,
  formatShortTermSummary,
  formatWeight,
  getFoodFreshness,
  getFoodTermLabel,
} from '../data/repository';
import { DashboardCard } from '../components/DashboardCard';
import { getCategoryIcon } from '../components/ReportCard';
import { AcceptDonationModal } from '../components/AcceptDonationModal';
import type { AcceptorClaimDetails } from '../firebase/FirebaseRepository';

interface AshramDashboardScreenProps {
  user: User;
  mode: 'available' | 'pickups';
  availableDonations: DonationOffer[];
  myDonations: DonationOffer[];
  displayUnit: 'kg' | 'lbs';
  onSwitchMode: (next: 'available' | 'pickups') => void;
  onOpenProfile: () => void;
  onClaimDonation: (donation: DonationOffer, details: AcceptorClaimDetails) => Promise<void>;
  onMarkPickedUp: (donation: DonationOffer) => Promise<void>;
  onReleaseDonation: (donation: DonationOffer) => Promise<void>;
}

const CATEGORIES: Array<'All' | FoodCategory> = ['All', ...Object.values(FoodCategory)];

export const AshramDashboardScreen: React.FC<AshramDashboardScreenProps> = ({
  user,
  mode,
  availableDonations,
  myDonations,
  displayUnit,
  onSwitchMode,
  onOpenProfile,
  onClaimDonation,
  onMarkPickedUp,
  onReleaseDonation,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [termFilter, setTermFilter] = useState<'all' | FoodTerm>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | FoodCategory>('All');
  const [busyDonationId, setBusyDonationId] = useState<string | null>(null);
  const [claimingDonation, setClaimingDonation] = useState<DonationOffer | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const ashramTitle = user.organizationName || user.name;

  const stats = useMemo(() => {
    const availableKg = availableDonations.reduce(
      (sum, d) => sum + convertToKg(d.quantity, d.unit),
      0
    );
    const activeClaims = myDonations.filter((d) => d.status === DonationOfferStatus.CLAIMED);
    const pickedUp = myDonations.filter((d) => d.status === DonationOfferStatus.PICKED_UP);
    const receivedKg = pickedUp.reduce((sum, d) => sum + convertToKg(d.quantity, d.unit), 0);
    return {
      availableCount: availableDonations.length,
      availableKg,
      activeClaimCount: activeClaims.length,
      pickedUpCount: pickedUp.length,
      receivedKg,
    };
  }, [availableDonations, myDonations]);

  const sourceList = mode === 'available' ? availableDonations : myDonations;

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceList.filter((item) => {
      if (termFilter !== 'all' && item.foodTerm !== termFilter) return false;
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.foodName.toLowerCase().includes(q) ||
        item.providerName.toLowerCase().includes(q) ||
        item.pickupLocation.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [sourceList, termFilter, categoryFilter, searchQuery]);

  const runAction = async (donationId: string, fn: () => Promise<void>) => {
    setBusyDonationId(donationId);
    try {
      await fn();
    } finally {
      setBusyDonationId(null);
    }
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || termFilter !== 'all' || categoryFilter !== 'All';

  return (
    <div className="space-y-6">
      {/* Ashram Header */}
      <header className="flex items-center justify-between gap-4 pt-1">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sky-700 dark:text-sky-400 text-xs font-semibold mb-1">
            <Building2 className="w-4 h-4 shrink-0" />
            <span className="truncate">Ashram Portal · {user.location}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight truncate">
            {ashramTitle}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
            {mode === 'available'
              ? 'Claim fresh short-term meals and long-term pantry staples in real time.'
              : 'Manage your claimed food pickups and confirm received donations.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open profile"
          className="w-12 h-12 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-700 bg-sky-50 dark:bg-sky-950/60 shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          {user.avatarUrl && !avatarFailed ? (
            <img
              src={user.avatarUrl}
              alt={ashramTitle}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="font-display font-bold text-sm text-sky-800 dark:text-sky-300">
              {ashramTitle
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </span>
          )}
        </button>
      </header>

      {/* Ashram KPI Strip */}
      <section aria-label="Ashram donation summary">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <DashboardCard
            title="Available Now"
            value={String(stats.availableCount)}
            subtitle={`${formatWeight(stats.availableKg, displayUnit)} pantry weight`}
            icon={HeartHandshake}
            tone="sky"
            onClick={() => onSwitchMode('available')}
          />
          <DashboardCard
            title="Active Pickups"
            value={String(stats.activeClaimCount)}
            subtitle="Claimed by your Ashram"
            icon={Clock}
            tone="amber"
            onClick={() => onSwitchMode('pickups')}
          />
          <div className="col-span-2 sm:col-span-1">
            <DashboardCard
              title="Food Received"
              value={formatWeight(stats.receivedKg, displayUnit)}
              subtitle={`${stats.pickedUpCount} completed ${stats.pickedUpCount === 1 ? 'pickup' : 'pickups'}`}
              icon={PackageCheck}
              tone="emerald"
              onClick={() => onSwitchMode('pickups')}
            />
          </div>
        </div>
      </section>

      {/* View Switcher: Available Donations vs My Pickups */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/80">
        <button
          type="button"
          onClick={() => onSwitchMode('available')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
            mode === 'available'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <HeartHandshake className="w-4 h-4 shrink-0" />
          <span>Available Food ({stats.availableCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onSwitchMode('pickups')}
          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
            mode === 'pickups'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <PackageCheck className="w-4 h-4 shrink-0" />
          <span>My Pickups ({myDonations.length})</span>
        </button>
      </div>

      {/* Search + Shelf-Life Term & Category Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by food item, provider name, or pickup area..."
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

        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/80">
          {(
            [
              { value: 'all', label: 'All Shelf Life' },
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
                className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate ${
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

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-emerald-700 border-emerald-700 text-white dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {cat === 'All' ? 'All Categories' : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span className="tabular-nums">
          Showing {filteredList.length} {filteredList.length === 1 ? 'listing' : 'listings'}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTermFilter('all');
              setCategoryFilter('All');
            }}
            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline py-1"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Donation Cards Grid */}
      {filteredList.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-8 border border-zinc-200/80 dark:border-zinc-800 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto mb-2">
            {mode === 'available' ? (
              <HeartHandshake className="w-5 h-5" />
            ) : (
              <Package className="w-5 h-5" />
            )}
          </div>
          <p className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
            {mode === 'available'
              ? 'No available food donations right now'
              : 'No claimed pickups yet'}
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {mode === 'available'
              ? 'New surplus food donations posted by providers will appear here automatically in real time.'
              : 'Claim an available donation from the Available Food feed to coordinate pickup.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredList.map((donation) => {
            const CategoryIcon = getCategoryIcon(donation.category);
            const isShortTerm = donation.foodTerm === FoodTerm.SHORT_TERM;
            const freshness = getFoodFreshness({
              foodTerm: donation.foodTerm,
              category: donation.category,
              preparedDate: donation.preparedDate,
              preparedTime: donation.preparedTime,
              expiresAtMs: donation.expiresAtMs,
              expiryDate: donation.expiryDate,
              date: donation.preparedDate || '',
            });
            const isBusy = busyDonationId === donation.id;

            return (
              <article
                key={donation.id}
                className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden flex flex-col justify-between"
              >
                <div className="p-4 space-y-3.5">
                  {/* Top Photo / Title / Quantity */}
                  <div className="flex items-start gap-3.5">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                      {donation.imageUrl ? (
                        <img
                          src={donation.imageUrl}
                          alt={donation.foodName}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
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
                        <h3 className="font-display font-bold text-base text-zinc-900 dark:text-zinc-50 leading-snug truncate">
                          {donation.foodName}
                        </h3>
                        {!isShortTerm && donation.quantity > 0 && (
                          <span className="font-display font-bold text-base text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap shrink-0">
                            {formatQuantity(donation.quantity, donation.unit)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {getFoodTermLabel(donation.foodTerm)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{donation.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTimestamp(donation.createdAt)}</span>
                      </div>

                      {isShortTerm && (donation.preparedTime || donation.preparedDate) && (
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                          {formatShortTermSummary(donation.preparedTime, donation.preparedDate)}
                        </div>
                      )}

                      {freshness && (
                        <div
                          className={`inline-flex items-center gap-1 text-xs font-semibold mt-1.5 tabular-nums ${
                            freshness.state === 'expired'
                              ? 'text-rose-600 dark:text-rose-400'
                              : freshness.state === 'today' || freshness.state === 'soon'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {freshness.status} · {freshness.shortLabel}
                            {!isShortTerm && donation.expiryDate
                              ? ` (${formatCalendarDate(donation.expiryDate)})`
                              : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Provider & Pickup Metadata */}
                  <div className="space-y-1.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                    <div className="flex items-center gap-2">
                      <UserIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {donation.providerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">{donation.pickupLocation}</span>
                    </div>
                    {donation.contactPhone && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <a
                          href={`tel:${donation.contactPhone}`}
                          className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline tabular-nums"
                        >
                          {donation.contactPhone}
                        </a>
                      </div>
                    )}
                    {donation.notes && (
                      <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed pt-1">
                        {donation.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="px-4 py-3 bg-zinc-50/80 dark:bg-zinc-950/60 border-t border-zinc-100 dark:border-zinc-800">
                  {donation.status === DonationOfferStatus.AVAILABLE && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setClaimingDonation(donation)}
                      className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <HeartHandshake className="w-4 h-4" />
                      )}
                      <span>Accept &amp; Claim Pickup</span>
                    </button>
                  )}

                  {donation.status === DonationOfferStatus.CLAIMED && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void runAction(donation.id, () => onMarkPickedUp(donation))}
                        className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>Mark Picked Up</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(donation.id, () => onReleaseDonation(donation))
                        }
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-60 text-zinc-700 dark:text-zinc-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Release</span>
                      </button>
                    </div>
                  )}

                  {donation.status === DonationOfferStatus.PICKED_UP && (
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-400 py-1">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Picked Up &amp; Received
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                        {formatRelativeTimestamp(donation.updatedAt)}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <AcceptDonationModal
        donation={claimingDonation}
        acceptorUser={user}
        onClose={() => setClaimingDonation(null)}
        onConfirm={(donation, details) =>
          runAction(donation.id, () => onClaimDonation(donation, details))
        }
      />
    </div>
  );
};
