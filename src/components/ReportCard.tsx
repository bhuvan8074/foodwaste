import React, { useState } from 'react';
import {
  AlertTriangle,
  Apple,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Croissant,
  Gift,
  HeartHandshake,
  MapPin,
  Milk,
  Package,
  Recycle,
  Salad,
  Truck,
  Utensils,
} from 'lucide-react';
import {
  DonationOffer,
  DonationOfferStatus,
  DonationTrackingStatus,
  FoodActionMode,
  FoodCategory,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  WasteStatus,
} from '../model/types';
import {
  formatCalendarDate,
  formatQuantity,
  formatShortTermSummary,
  getDonationTrackingStatus,
  getFoodFreshness,
  getFoodTermLabel,
} from '../data/repository';

interface ReportCardProps {
  report: FoodWasteReport;
  donation?: DonationOffer;
  onSelect: (report: FoodWasteReport) => void;
  onMarkConsumed?: (reportId: string) => void;
  onDonate?: (report: FoodWasteReport) => void;
  compact?: boolean;
}

export function getCategoryIcon(category: FoodCategory) {
  switch (category) {
    case FoodCategory.CATERING_FOOD:
    case FoodCategory.COOKED_FOOD:
    case FoodCategory.HOTEL_FOOD:
    case FoodCategory.RICE:
    case FoodCategory.MEAT:
      return Utensils;
    case FoodCategory.VEGETABLES:
      return Salad;
    case FoodCategory.FRUITS:
      return Apple;
    case FoodCategory.BAKERY:
    case FoodCategory.BREAD:
      return Croissant;
    case FoodCategory.MILK:
    case FoodCategory.DAIRY:
      return Milk;
    default:
      return Package;
  }
}

export function getStatusMeta(status: WasteStatus): {
  label: string;
  textClass: string;
  bgClass: string;
  Icon: typeof Clock;
} {
  switch (status) {
    case WasteStatus.REPORTED:
      return {
        label: 'Tracked',
        textClass: 'text-emerald-800 dark:text-emerald-300',
        bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
        Icon: Clock,
      };
    case WasteStatus.COLLECTED:
      return {
        label: 'Collected',
        textClass: 'text-indigo-800 dark:text-indigo-300',
        bgClass: 'bg-indigo-50 dark:bg-indigo-950/60',
        Icon: Truck,
      };
    case WasteStatus.DONATED:
      return {
        label: 'Donated',
        textClass: 'text-sky-800 dark:text-sky-300',
        bgClass: 'bg-sky-50 dark:bg-sky-950/60',
        Icon: Gift,
      };
    case WasteStatus.RECYCLED:
      return {
        label: 'Recycled',
        textClass: 'text-emerald-800 dark:text-emerald-300',
        bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
        Icon: Recycle,
      };
    case WasteStatus.CONSUMED:
      return {
        label: 'Consumed',
        textClass: 'text-emerald-800 dark:text-emerald-300',
        bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
        Icon: CheckCircle2,
      };
    case WasteStatus.WASTED:
      return {
        label: 'Expired',
        textClass: 'text-rose-800 dark:text-rose-300',
        bgClass: 'bg-rose-50 dark:bg-rose-950/60',
        Icon: AlertTriangle,
      };
    case WasteStatus.COMPLETED:
      return {
        label: 'Completed',
        textClass: 'text-teal-800 dark:text-teal-300',
        bgClass: 'bg-teal-50 dark:bg-teal-950/60',
        Icon: CheckCircle2,
      };
  }
}

export function getFreshnessBadgeMeta(status: FreshnessStatus): {
  textClass: string;
  bgClass: string;
} {
  switch (status) {
    case FreshnessStatus.EXPIRED:
      return {
        textClass: 'text-rose-800 dark:text-rose-300',
        bgClass: 'bg-rose-50 dark:bg-rose-950/60',
      };
    case FreshnessStatus.EXPIRING_SOON:
      return {
        textClass: 'text-amber-800 dark:text-amber-300',
        bgClass: 'bg-amber-50 dark:bg-amber-950/60',
      };
    case FreshnessStatus.FRESH:
    default:
      return {
        textClass: 'text-emerald-800 dark:text-emerald-300',
        bgClass: 'bg-emerald-50 dark:bg-emerald-950/60',
      };
  }
}

export function getDonationStatusText(donation?: DonationOffer): string | null {
  if (!donation || donation.status === DonationOfferStatus.CANCELLED) return null;
  const pickupText = donation.pickupLocation ? `Pickup: ${donation.pickupLocation}` : '';

  if (donation.status === DonationOfferStatus.PICKED_UP) {
    if (donation.ashramName) {
      return `Picked Up by ${donation.ashramName}`;
    }
    return pickupText ? `Picked Up · ${pickupText}` : 'Picked Up';
  }
  if (donation.status === DonationOfferStatus.CLAIMED && donation.ashramName) {
    return `Accepted by ${donation.ashramName}${donation.acceptorPhone ? ` · ${donation.acceptorPhone}` : ''}`;
  }
  return pickupText
    ? `${DonationTrackingStatus.REQUESTED} · ${pickupText}`
    : DonationTrackingStatus.REQUESTED;
}

export const ReportCard: React.FC<ReportCardProps> = ({
  report,
  donation,
  onSelect,
  onMarkConsumed,
  onDonate,
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const CategoryIcon = getCategoryIcon(report.category);
  const isShortTerm = report.foodTerm === FoodTerm.SHORT_TERM;
  const showImage = Boolean(report.imageUrl) && !imgFailed;
  const freshness = getFoodFreshness(report);
  const donationTracking = getDonationTrackingStatus(report, donation);
  const donationText = getDonationStatusText(donation);

  const isConsumedOrFinal =
    report.status === WasteStatus.COMPLETED ||
    report.status === WasteStatus.DONATED ||
    report.status === WasteStatus.RECYCLED ||
    report.status === WasteStatus.CONSUMED ||
    donationTracking === DonationTrackingStatus.DONATED;

  const isExpired =
    !isConsumedOrFinal &&
    (report.status === WasteStatus.WASTED || freshness?.status === FreshnessStatus.EXPIRED);

  const isExpiringSoon =
    !isConsumedOrFinal && !isExpired && freshness?.status === FreshnessStatus.EXPIRING_SOON;

  const hasActiveDonationRequest =
    donationTracking === DonationTrackingStatus.REQUESTED ||
    donationTracking === DonationTrackingStatus.DONATED;

  const canTakeAction = !isConsumedOrFinal && !isExpired && !hasActiveDonationRequest;

  // Determine the single crisp status label to display
  const primaryBadge = (() => {
    if (donationTracking === DonationTrackingStatus.DONATED) {
      return getStatusMeta(WasteStatus.DONATED);
    }
    if (donationTracking === DonationTrackingStatus.REQUESTED) {
      return {
        label: DonationTrackingStatus.REQUESTED,
        textClass: 'text-sky-800 dark:text-sky-300',
        bgClass: 'bg-sky-50 dark:bg-sky-950/60',
        Icon: HeartHandshake,
      };
    }
    if (report.status === WasteStatus.CONSUMED || report.status === WasteStatus.COMPLETED || report.status === WasteStatus.RECYCLED) {
      return getStatusMeta(report.status);
    }
    if (freshness) {
      const style = getFreshnessBadgeMeta(freshness.status);
      return {
        label: freshness.status,
        textClass: style.textClass,
        bgClass: style.bgClass,
        Icon: freshness.status === FreshnessStatus.EXPIRED ? AlertTriangle : Clock,
      };
    }
    return getStatusMeta(report.status);
  })();

  const BadgeIcon = primaryBadge.Icon;
  const qtyText = !isShortTerm && report.quantity > 0 ? formatQuantity(report.quantity, report.unit) : '';

  return (
    <div
      className={`w-full bg-white dark:bg-zinc-900 rounded-2xl border transition-colors duration-150 overflow-hidden flex flex-col justify-between ${
        isExpired
          ? 'border-rose-200/90 dark:border-rose-900/70'
          : isExpiringSoon
            ? 'border-amber-300 dark:border-amber-800/80'
            : 'border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(report)}
        className="w-full text-left p-3.5 sm:p-4 active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 flex items-center gap-3.5"
      >
        {/* Thumbnail or Domain Icon Fallback */}
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
          {showImage ? (
            <img
              src={report.imageUrl}
              alt={report.foodName}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-50 to-zinc-100 dark:from-emerald-950/50 dark:to-zinc-800 text-emerald-700 dark:text-emerald-400">
              <CategoryIcon className="w-6 h-6" strokeWidth={1.9} />
            </div>
          )}
        </div>

        {/* Main Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display font-semibold text-[15px] text-zinc-900 dark:text-zinc-50 truncate">
              {report.foodName}
            </h3>
            {qtyText && (
              <span className="font-display font-bold text-[15px] text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap shrink-0">
                {qtyText}
              </span>
            )}
          </div>

          {/* Clean Unboxed Metadata Line */}
          <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              {getFoodTermLabel(report.foodTerm)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{report.category}</span>
            {report.actionMode === FoodActionMode.REMIND && !isConsumedOrFinal && !isExpired && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                  <Bell className="w-3 h-3" />
                  Remind
                </span>
              </>
            )}
          </div>

          {/* Short-Term Prepared Details OR Long-Term MFG/Expiry Details */}
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] mt-1">
            {isShortTerm ? (
              <span className="text-zinc-500 dark:text-zinc-400">
                {formatShortTermSummary(report.preparedTime, report.preparedDate)}
              </span>
            ) : (
              <>
                {report.mfgDate && (
                  <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                    MFG: {formatCalendarDate(report.mfgDate)}
                  </span>
                )}
                {report.mfgDate && report.expiryDate && (
                  <span aria-hidden="true" className="text-zinc-400">
                    ·
                  </span>
                )}
                {report.expiryDate && (
                  <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Exp: {formatCalendarDate(report.expiryDate)}
                  </span>
                )}
              </>
            )}
          </div>

          {/* Dynamic Remaining Time */}
          {freshness && !isConsumedOrFinal && (
            <div
              className={`flex items-center gap-1 text-xs font-semibold mt-1 tabular-nums ${
                isExpired
                  ? 'text-rose-600 dark:text-rose-400'
                  : isExpiringSoon
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {isExpired || isExpiringSoon ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              )}
              <span className="truncate">{freshness.label}</span>
            </div>
          )}

          {donationText && (
            <div className="flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 mt-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{donationText}</span>
            </div>
          )}

          {/* Bottom Row: Status Indicator */}
          <div className="flex items-center justify-between gap-2 mt-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 ${primaryBadge.bgClass} ${primaryBadge.textClass}`}
            >
              <BadgeIcon className="w-3 h-3" strokeWidth={2.3} />
              {primaryBadge.label}
            </span>
            {compact && <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />}
          </div>
        </div>
      </button>

      {canTakeAction && (onMarkConsumed || onDonate) && (
        <div className="px-3.5 sm:px-4 pb-3 pt-2 flex items-center justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800/80">
          {onDonate && (
            <button
              type="button"
              onClick={() => onDonate(report)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-800 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            >
              <HeartHandshake className="w-3.5 h-3.5" />
              Donate Food
            </button>
          )}
          {onMarkConsumed && (
            <button
              type="button"
              onClick={() => onMarkConsumed(report.id)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Consumed
            </button>
          )}
        </div>
      )}
    </div>
  );
};
