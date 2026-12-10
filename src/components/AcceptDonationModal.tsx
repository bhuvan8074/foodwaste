import React, { useEffect, useState } from 'react';
import {
  Building2,
  HeartHandshake,
  Loader2,
  MapPin,
  Phone,
  User as UserIcon,
  X,
} from 'lucide-react';
import { DonationOffer, FoodTerm, User } from '../model/types';
import {
  formatQuantity,
  formatShortTermSummary,
  getFoodTermLabel,
} from '../data/repository';
import {
  AcceptorClaimDetails,
  validateContactPhone,
} from '../firebase/FirebaseRepository';

interface AcceptDonationModalProps {
  donation: DonationOffer | null;
  acceptorUser: User;
  onClose: () => void;
  onConfirm: (donation: DonationOffer, details: AcceptorClaimDetails) => Promise<void> | void;
}

export const AcceptDonationModal: React.FC<AcceptDonationModalProps> = ({
  donation,
  acceptorUser,
  onClose,
  onConfirm,
}) => {
  const [acceptorName, setAcceptorName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [locationError, setLocationError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!donation) return;
    setAcceptorName(acceptorUser.organizationName || acceptorUser.name || '');
    setContactPerson(acceptorUser.name || '');
    setPhone(acceptorUser.phone || '');
    setLocation(acceptorUser.location || '');
    setNotes('');
    setNameError('');
    setPhoneError('');
    setLocationError('');
    setGeneralError('');
    // Only reset form fields when opening a different donation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donation?.id]);

  if (!donation) return null;

  const isShortTerm = donation.foodTerm === FoodTerm.SHORT_TERM;
  const isOwnDonation = donation.providerId === acceptorUser.id;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError('');
    setPhoneError('');
    setLocationError('');
    setGeneralError('');

    if (isOwnDonation) {
      setGeneralError('You cannot accept a donation posted by your own account.');
      return;
    }

    let hasError = false;
    const trimmedName = acceptorName.trim();
    if (!trimmedName) {
      setNameError('Please enter your organization or acceptor name.');
      hasError = true;
    }

    const phoneCheck = validateContactPhone(phone);
    if (!phoneCheck.valid) {
      setPhoneError(phoneCheck.error || 'Please enter a valid contact number.');
      hasError = true;
    }

    const trimmedLocation = location.trim();
    if (!trimmedLocation) {
      setLocationError('Please enter your address or location.');
      hasError = true;
    }

    if (hasError) return;

    setIsSubmitting(true);
    try {
      await onConfirm(donation, {
        acceptorName: trimmedName.slice(0, 120),
        contactPerson: (contactPerson.trim() || trimmedName).slice(0, 120),
        phone: phone.trim().slice(0, 32),
        location: trimmedLocation.slice(0, 160),
        notes: notes.trim().slice(0, 300),
      });
      onClose();
    } catch (err) {
      setGeneralError(
        err instanceof Error ? err.message : 'Could not accept donation. Please try again.'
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
      aria-labelledby="accept-donation-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-3 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <HeartHandshake className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2
              id="accept-donation-title"
              className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50 truncate"
            >
              Accept Donation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close accept dialog"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          id="accept-donation-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4"
        >
          {/* Donation Summary */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-zinc-900 dark:text-zinc-50 truncate">
                {donation.foodName}
              </h3>
              {!isShortTerm && donation.quantity > 0 && (
                <span className="font-display font-bold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                  {formatQuantity(donation.quantity, donation.unit)}
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {getFoodTermLabel(donation.foodTerm)} · {donation.category}
              {isShortTerm && (donation.preparedTime || donation.preparedDate)
                ? ` · ${formatShortTermSummary(donation.preparedTime, donation.preparedDate)}`
                : ''}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Pickup:{' '}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {donation.pickupLocation}
              </span>
            </p>
          </div>

          {generalError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
            >
              {generalError}
            </div>
          )}

          {/* Organization / Acceptor Name */}
          <div>
            <label
              htmlFor="accept-org-name"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Acceptor / Ashram Name *
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="accept-org-name"
                type="text"
                required
                maxLength={120}
                value={acceptorName}
                onChange={(e) => {
                  setAcceptorName(e.target.value);
                  if (nameError) setNameError('');
                }}
                placeholder="Enter your Ashram, organization, or full name"
                className={`w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 ${
                  nameError
                    ? 'border-rose-500 focus:ring-rose-500'
                    : 'border-zinc-200 dark:border-zinc-800 focus:ring-emerald-600'
                }`}
              />
            </div>
            {nameError && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {nameError}
              </p>
            )}
          </div>

          {/* Contact Person */}
          <div>
            <label
              htmlFor="accept-contact-person"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Contact Person
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="accept-contact-person"
                type="text"
                maxLength={120}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Name of person picking up"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {/* Contact Phone */}
          <div>
            <label
              htmlFor="accept-phone"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Contact Number *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="accept-phone"
                type="tel"
                inputMode="tel"
                required
                maxLength={32}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError('');
                }}
                placeholder="Enter your reachable phone number"
                className={`w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 tabular-nums focus:outline-none focus:ring-2 ${
                  phoneError
                    ? 'border-rose-500 focus:ring-rose-500'
                    : 'border-zinc-200 dark:border-zinc-800 focus:ring-emerald-600'
                }`}
              />
            </div>
            {phoneError && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {phoneError}
              </p>
            )}
          </div>

          {/* Acceptor Location */}
          <div>
            <label
              htmlFor="accept-location"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Your Address / Location *
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="accept-location"
                type="text"
                required
                maxLength={160}
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  if (locationError) setLocationError('');
                }}
                placeholder="Enter your address or area"
                className={`w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 ${
                  locationError
                    ? 'border-rose-500 focus:ring-rose-500'
                    : 'border-zinc-200 dark:border-zinc-800 focus:ring-emerald-600'
                }`}
              />
            </div>
            {locationError && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {locationError}
              </p>
            )}
          </div>

          {/* Optional ETA / Pickup Note */}
          <div>
            <label
              htmlFor="accept-notes"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Pickup ETA / Note (Optional)
            </label>
            <input
              id="accept-notes"
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Arriving in 25 minutes"
              className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Your acceptor details will be sent to the provider right away so they can coordinate
            handover and mark the donation as Picked Up.
          </p>
        </form>

        <div className="px-5 py-3.5 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 pb-safe">
          <button
            type="submit"
            form="accept-donation-form"
            disabled={isSubmitting}
            className="w-full min-h-[48px] rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <HeartHandshake className="w-4 h-4" />
            )}
            <span>{isSubmitting ? 'Confirming...' : 'Confirm & Accept Donation'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
