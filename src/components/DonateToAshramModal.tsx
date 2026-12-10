import React, { useEffect, useState } from 'react';
import {
  Clock,
  HeartHandshake,
  Loader2,
  MapPin,
  Phone,
  X,
} from 'lucide-react';
import {
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
} from '../model/types';
import {
  formatCalendarDate,
  formatQuantity,
  formatShortTermSummary,
  getFoodFreshness,
  getFoodTermLabel,
} from '../data/repository';
import {
  DonationRequestDetails,
  validateContactPhone,
} from '../firebase/FirebaseRepository';
import { getCategoryIcon } from './ReportCard';

interface DonateToAshramModalProps {
  report: FoodWasteReport | null;
  onClose: () => void;
  onConfirm: (
    report: FoodWasteReport,
    details: DonationRequestDetails
  ) => Promise<void> | void;
}

export const DonateToAshramModal: React.FC<DonateToAshramModalProps> = ({
  report,
  onClose,
  onConfirm,
}) => {
  const [pickupLocation, setPickupLocation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [pickupError, setPickupError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Always start Pickup Address and Contact Number empty — no predefined or default kitchen locations
  useEffect(() => {
    if (!report) return;
    setPickupLocation('');
    setContactPhone('');
    setNotes('');
    setPickupError('');
    setPhoneError('');
    setGeneralError('');
  }, [report]);

  if (!report) return null;

  const CategoryIcon = getCategoryIcon(report.category);
  const freshness = getFoodFreshness(report);
  const isShortTerm = report.foodTerm === FoodTerm.SHORT_TERM;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPickupError('');
    setPhoneError('');
    setGeneralError('');

    if (freshness && !freshness.isSafeToDonate) {
      setGeneralError('Expired or unsafe food cannot be selected for donation.');
      return;
    }

    let hasError = false;
    const trimmedPickup = pickupLocation.trim();
    if (!trimmedPickup) {
      setPickupError('Pickup Address is required. Please enter your actual pickup location.');
      hasError = true;
    }

    const phoneValidation = validateContactPhone(contactPhone);
    if (!phoneValidation.valid) {
      setPhoneError(phoneValidation.error || 'Please enter a valid contact number.');
      hasError = true;
    }

    if (hasError) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirm(report, {
        pickupLocation: trimmedPickup.slice(0, 120),
        contactPhone: contactPhone.trim().slice(0, 32),
        notes: notes.trim().slice(0, 500),
      });
      onClose();
    } catch (err) {
      setGeneralError(
        err instanceof Error
          ? err.message
          : 'Could not submit donation request. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center sm:hidden">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-2 min-w-0">
            <HeartHandshake className="w-5 h-5 text-sky-700 dark:text-sky-400 shrink-0" />
            <h2
              id="donate-modal-title"
              className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50 truncate"
            >
              Donate Food
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close donate dialog"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="overflow-y-auto p-5 space-y-4 pb-8">
          {/* Linked Food Item Preview */}
          <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800">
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
                <CategoryIcon className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-50 truncate">
                  {report.foodName}
                </h3>
                {!isShortTerm && report.quantity > 0 && (
                  <span className="font-display font-bold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatQuantity(report.quantity, report.unit)}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                {getFoodTermLabel(report.foodTerm)} · {report.category}
              </p>
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] mt-1">
                {isShortTerm ? (
                  <span className="text-zinc-600 dark:text-zinc-400">
                    {formatShortTermSummary(report.preparedTime, report.preparedDate)}
                  </span>
                ) : (
                  report.expiryDate && (
                    <span className="text-zinc-600 dark:text-zinc-400 tabular-nums">
                      Exp: {formatCalendarDate(report.expiryDate)}
                    </span>
                  )
                )}
                {freshness && (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                      freshness.status === FreshnessStatus.EXPIRING_SOON
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    {freshness.status} · {freshness.shortLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {generalError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
            >
              {generalError}
            </div>
          )}

          {/* Mandatory Pickup Address */}
          <div>
            <label
              htmlFor="donate-pickup-location"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Pickup Address *
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5 pointer-events-none" />
              <textarea
                id="donate-pickup-location"
                rows={2}
                required
                maxLength={120}
                value={pickupLocation}
                onChange={(e) => {
                  setPickupLocation(e.target.value);
                  if (pickupError) setPickupError('');
                }}
                placeholder="Enter your pickup address (street, building, area, or landmark)"
                aria-invalid={Boolean(pickupError)}
                aria-describedby={pickupError ? 'donate-pickup-error' : undefined}
                className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 resize-none ${
                  pickupError
                    ? 'border-rose-500 dark:border-rose-500 focus:ring-rose-500'
                    : 'border-zinc-200 dark:border-zinc-800 focus:ring-sky-600'
                }`}
              />
            </div>
            {pickupError && (
              <p
                id="donate-pickup-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {pickupError}
              </p>
            )}
          </div>

          {/* Mandatory Contact Number */}
          <div>
            <label
              htmlFor="donate-contact-phone"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Contact Number *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="donate-contact-phone"
                type="tel"
                inputMode="tel"
                required
                maxLength={32}
                value={contactPhone}
                onChange={(e) => {
                  setContactPhone(e.target.value);
                  if (phoneError) setPhoneError('');
                }}
                placeholder="Enter your contact number (e.g., +91 98765 43210)"
                aria-invalid={Boolean(phoneError)}
                aria-describedby={phoneError ? 'donate-phone-error' : undefined}
                className={`w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 tabular-nums focus:outline-none focus:ring-2 ${
                  phoneError
                    ? 'border-rose-500 dark:border-rose-500 focus:ring-rose-500'
                    : 'border-zinc-200 dark:border-zinc-800 focus:ring-sky-600'
                }`}
              />
            </div>
            {phoneError && (
              <p
                id="donate-phone-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {phoneError}
              </p>
            )}
          </div>

          {/* Optional Pickup Notes */}
          <div>
            <label
              htmlFor="donate-notes"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Pickup Notes (Optional)
            </label>
            <textarea
              id="donate-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Packaging details or preferred pickup timing..."
              className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-sky-600 resize-none"
            />
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            This donation will be linked directly to your original food record with your pickup
            address and contact number.
          </p>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[48px] rounded-xl bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <HeartHandshake className="w-4 h-4" />
            )}
            <span>{isSubmitting ? 'Submitting...' : 'Donate Food'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
