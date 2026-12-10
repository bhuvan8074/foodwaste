import React, { useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  HeartHandshake,
  MapPin,
  Package,
  Phone,
  Tag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DonationOffer,
  DonationOfferStatus,
  DonationTrackingStatus,
  FoodActionMode,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  WasteStatus,
} from '../model/types';
import {
  formatCalendarDate,
  formatQuantity,
  formatRelativeDate,
  formatShortTermSummary,
  getDonationTrackingStatus,
  getFoodFreshness,
  getFoodTermLabel,
} from '../data/repository';
import {
  getCategoryIcon,
  getFreshnessBadgeMeta,
  getStatusMeta,
} from './ReportCard';

interface ReportDetailSheetProps {
  report: FoodWasteReport | null;
  donation?: DonationOffer;
  onClose: () => void;
  onUpdateStatus: (reportId: string, newStatus: WasteStatus) => void;
  onDonate?: (report: FoodWasteReport) => void;
  onMarkDonated?: (donation: DonationOffer) => void;
  onCancelDonation?: (donation: DonationOffer) => void;
  onDelete: (reportId: string) => void;
}

const ALL_STATUSES: WasteStatus[] = [
  WasteStatus.REPORTED,
  WasteStatus.CONSUMED,
  WasteStatus.WASTED,
  WasteStatus.RECYCLED,
  WasteStatus.COMPLETED,
];

export const ReportDetailSheet: React.FC<ReportDetailSheetProps> = ({
  report,
  donation,
  onClose,
  onUpdateStatus,
  onDonate,
  onMarkDonated,
  onCancelDonation,
  onDelete,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  if (!report) return null;

  const isShortTerm = report.foodTerm === FoodTerm.SHORT_TERM;
  const CategoryIcon = getCategoryIcon(report.category);
  const currentStatusMeta = getStatusMeta(report.status);
  const CurrentStatusIcon = currentStatusMeta.Icon;
  const showImage = Boolean(report.imageUrl) && !imgFailed;
  const freshness = getFoodFreshness(report);
  const donationTracking = getDonationTrackingStatus(report, donation);

  const isExpired = freshness?.status === FreshnessStatus.EXPIRED;
  const hasActiveDonation =
    Boolean(donation) && donation?.status !== DonationOfferStatus.CANCELLED;

  const canDonate =
    Boolean(onDonate) &&
    !hasActiveDonation &&
    report.status !== WasteStatus.DONATED &&
    report.status !== WasteStatus.CONSUMED &&
    report.status !== WasteStatus.COMPLETED &&
    report.status !== WasteStatus.WASTED &&
    !isExpired;

  const handleClose = () => {
    setConfirmingDelete(false);
    setImgFailed(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-detail-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div className="pt-3 pb-1 flex justify-center sm:hidden">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800">
          <h2
            id="report-detail-title"
            className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50 truncate pr-4"
          >
            Food Entry Details
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close report details"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {/* Photo */}
          <div className="w-full aspect-[16/10] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-800">
            {showImage ? (
              <img
                src={report.imageUrl}
                alt={report.foodName}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 to-zinc-100 dark:from-emerald-950/40 dark:to-zinc-800 text-emerald-700 dark:text-emerald-400 gap-2">
                <CategoryIcon className="w-10 h-10" strokeWidth={1.6} />
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {report.category}
                </span>
              </div>
            )}
          </div>

          {/* Primary Title & Quantity (Long-Term) / Freshness Badge */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                {report.foodName}
              </h3>
              <div className="mt-2 flex items-center flex-wrap gap-2">
                {freshness && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
                      getFreshnessBadgeMeta(freshness.status).bgClass
                    } ${getFreshnessBadgeMeta(freshness.status).textClass}`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {freshness.status} · {freshness.label}
                  </span>
                )}
                {report.status !== WasteStatus.REPORTED && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${currentStatusMeta.bgClass} ${currentStatusMeta.textClass}`}
                  >
                    <CurrentStatusIcon className="w-3.5 h-3.5" />
                    {currentStatusMeta.label}
                  </span>
                )}
              </div>
            </div>
            {!isShortTerm && report.quantity > 0 && (
              <div className="text-right shrink-0">
                <div className="font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatQuantity(report.quantity, report.unit)}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Quantity</div>
              </div>
            )}
          </div>

          {/* Live Linked Donation Status Card */}
          {donation && donation.status !== DonationOfferStatus.CANCELLED && (
            <div className="p-3.5 rounded-2xl bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200/90 dark:border-sky-900 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-800 dark:text-sky-300 min-w-0">
                  <HeartHandshake className="w-4 h-4 shrink-0" />
                  <span className="truncate">Donation Details</span>
                </div>
                <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 whitespace-nowrap shrink-0">
                  {donation.status === DonationOfferStatus.CLAIMED
                    ? 'Accepted'
                    : donation.status === DonationOfferStatus.PICKED_UP
                      ? 'Picked Up'
                      : donationTracking}
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-sky-950/90 dark:text-sky-100/90">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="font-semibold">Pickup Address:</strong>{' '}
                    {donation.pickupLocation}
                  </span>
                </div>
                {donation.contactPhone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                    <span className="font-semibold">Your Contact:</span>
                    <span className="tabular-nums font-medium">{donation.contactPhone}</span>
                  </div>
                )}
                {donation.notes && (
                  <p className="text-sky-900/80 dark:text-sky-200/80 pt-0.5">{donation.notes}</p>
                )}
              </div>

              {/* Acceptor Details (Shown Once Accepted or Picked Up) */}
              {(donation.status === DonationOfferStatus.CLAIMED ||
                donation.status === DonationOfferStatus.PICKED_UP) &&
                donation.ashramName && (
                  <div className="p-3 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-display font-bold text-emerald-900 dark:text-emerald-200">
                      <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span>Acceptor Details</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-950 dark:text-emerald-100">
                      <Building2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span className="font-semibold">
                        {donation.ashramName}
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
                        <span>{donation.acceptorLocation}</span>
                      </div>
                    )}
                    {donation.acceptorNotes && (
                      <p className="text-emerald-900/80 dark:text-emerald-300/90 italic">
                        Note: {donation.acceptorNotes}
                      </p>
                    )}
                  </div>
                )}

              {donation.status === DonationOfferStatus.AVAILABLE && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    Waiting for an acceptor to claim pickup...
                  </span>
                  {onCancelDonation && (
                    <button
                      type="button"
                      onClick={() => onCancelDonation(donation)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-800 text-xs font-semibold text-sky-800 dark:text-sky-300 hover:bg-sky-100/60 dark:hover:bg-sky-950/60 whitespace-nowrap transition-colors"
                    >
                      Cancel Request
                    </button>
                  )}
                </div>
              )}

              {donation.status === DonationOfferStatus.CLAIMED && onMarkDonated && (
                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onMarkDonated(donation)}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark as Picked Up
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Structured Metadata (Separated by Food Type) */}
          <div className="grid grid-cols-2 gap-3 py-3 border-y border-zinc-100 dark:border-zinc-800 text-sm">
            <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
              <Package className="w-4 h-4 text-zinc-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Food Type</div>
                <div className="font-medium truncate">{getFoodTermLabel(report.foodTerm)}</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
              <Tag className="w-4 h-4 text-zinc-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Category</div>
                <div className="font-medium truncate">{report.category}</div>
              </div>
            </div>

            {isShortTerm ? (
              <>
                <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
                  <Clock className="w-4 h-4 text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Prepared</div>
                    <div className="font-medium truncate">
                      {formatShortTermSummary(report.preparedTime, report.preparedDate)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
                  <Bell className="w-4 h-4 text-zinc-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Action Mode</div>
                    <div className="font-medium truncate">
                      {report.actionMode || FoodActionMode.REMIND}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                {report.mfgDate && (
                  <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
                    <Clock className="w-4 h-4 text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Manufactured Date
                      </div>
                      <div className="font-medium truncate tabular-nums">
                        {formatCalendarDate(report.mfgDate)}
                      </div>
                    </div>
                  </div>
                )}
                {report.expiryDate && (
                  <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
                    <CalendarClock
                      className={`w-4 h-4 shrink-0 ${
                        freshness?.status === FreshnessStatus.EXPIRED
                          ? 'text-rose-600 dark:text-rose-400'
                          : freshness?.status === FreshnessStatus.EXPIRING_SOON
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Expiry Date
                      </div>
                      <div className="font-medium truncate tabular-nums">
                        {formatCalendarDate(report.expiryDate)}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
              <Calendar className="w-4 h-4 text-zinc-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Date Logged</div>
                <div className="font-medium truncate">
                  {formatRelativeDate(report.date)} ({report.date})
                </div>
              </div>
            </div>
            {donationTracking && (
              <div className="flex items-center gap-2.5 text-zinc-700 dark:text-zinc-300">
                <HeartHandshake className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Donation Status
                  </div>
                  <div className="font-medium truncate">{donationTracking}</div>
                </div>
              </div>
            )}
          </div>

          {/* Update Status Controls */}
          <div>
            <h4 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
              Actions
            </h4>
            {report.status === WasteStatus.COMPLETED ? (
              <p className="text-xs text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 px-3.5 py-2.5 rounded-xl">
                This food record is Completed and locked from further edits.
              </p>
            ) : isExpired ? (
              <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 rounded-xl leading-relaxed">
                This food item is past its freshness window and is shown under Expired Food. For
                safety, expired items cannot be donated.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {report.status !== WasteStatus.CONSUMED &&
                    report.status !== WasteStatus.DONATED &&
                    !hasActiveDonation && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(report.id, WasteStatus.CONSUMED)}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
                      >
                        Mark Consumed
                      </button>
                    )}

                  {canDonate && (
                    <button
                      type="button"
                      onClick={() => {
                        onDonate?.(report);
                        handleClose();
                      }}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <HeartHandshake className="w-4 h-4 shrink-0" />
                      Donate Food
                    </button>
                  )}
                </div>

                {report.status === WasteStatus.CONSUMED && (
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 rounded-xl">
                    Marked as Consumed before expiry and counted toward Food Saved.
                  </p>
                )}

                {!hasActiveDonation && report.status !== WasteStatus.DONATED && (
                  <div className="flex flex-wrap gap-2">
                    {ALL_STATUSES.map((status) => {
                      const isSelected = report.status === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={isSelected}
                          onClick={() => onUpdateStatus(report.id, status)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                            isSelected
                              ? 'bg-emerald-700 text-white dark:bg-emerald-600 cursor-default'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                          }`}
                        >
                          {status === WasteStatus.REPORTED ? 'Tracked' : status}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Delete Action */}
        <div className="px-5 py-3.5 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 pb-safe">
          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="w-full min-h-[44px] rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete Entry
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(report.id);
                  handleClose();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                Confirm Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
