import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  ImagePlus,
  Loader2,
  Package,
  RotateCcw,
  Sun,
  Sunset,
  Sunrise,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FoodActionMode,
  FoodCategory,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  LONG_TERM_CATEGORIES,
  PreparedTimeSlot,
  SHORT_TERM_CATEGORIES,
  WasteReason,
  WasteStatus,
  WasteUnit,
} from '../model/types';
import {
  addDaysToToday,
  computeShortTermExpiresAtMs,
  formatCalendarDate,
  formatFileSize,
  getExpiryInfo,
  getShortTermFreshness,
  getTodayDateString,
  optimizeImageBlob,
  OptimizedImageResult,
} from '../data/repository';
import { uploadOptimizedFoodImage } from '../firebase/FirebaseRepository';
import { CameraCaptureModal } from '../components/CameraCaptureModal';

type PhotoUploadStatus = 'idle' | 'optimizing' | 'uploading' | 'ready' | 'error';

export interface SubmitFoodReportPayload extends Omit<FoodWasteReport, 'id' | 'createdAt'> {}

interface ReportScreenProps {
  userId: string;
  onSubmitReport: (report: SubmitFoodReportPayload) => Promise<void> | void;
}

const LONG_TERM_UNITS: Array<{ value: WasteUnit; label: string }> = [
  { value: WasteUnit.KG, label: 'KG' },
  { value: WasteUnit.G, label: 'Grams (g)' },
  { value: WasteUnit.LITERS, label: 'Litres' },
  { value: WasteUnit.PACKETS, label: 'Packets' },
  { value: WasteUnit.LBS, label: 'Pounds (lbs)' },
  { value: WasteUnit.BAGS, label: 'Bags' },
];

const PREPARED_TIME_SLOTS: Array<{
  value: PreparedTimeSlot;
  label: string;
  hint: string;
  Icon: typeof Sunrise;
}> = [
  { value: PreparedTimeSlot.MORNING, label: 'Morning', hint: '6 AM – 11 AM', Icon: Sunrise },
  { value: PreparedTimeSlot.AFTERNOON, label: 'Afternoon', hint: '12 PM – 4 PM', Icon: Sun },
  { value: PreparedTimeSlot.EVENING, label: 'Evening', hint: '5 PM – 10 PM', Icon: Sunset },
];

function getDefaultPreparedTimeSlot(): PreparedTimeSlot {
  const hour = new Date().getHours();
  if (hour < 12) return PreparedTimeSlot.MORNING;
  if (hour < 17) return PreparedTimeSlot.AFTERNOON;
  return PreparedTimeSlot.EVENING;
}

export const ReportScreen: React.FC<ReportScreenProps> = ({ userId, onSubmitReport }) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);

  const [foodTerm, setFoodTerm] = useState<FoodTerm>(FoodTerm.SHORT_TERM);
  const [foodName, setFoodName] = useState('');

  // Short-term fields
  const [shortTermCategory, setShortTermCategory] = useState<FoodCategory>(
    FoodCategory.COOKED_FOOD
  );
  const [preparedTime, setPreparedTime] = useState<PreparedTimeSlot>(() =>
    getDefaultPreparedTimeSlot()
  );
  const [preparedDate, setPreparedDate] = useState(getTodayDateString());

  // Long-term fields
  const [longTermCategory, setLongTermCategory] = useState<FoodCategory>(FoodCategory.RICE);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<WasteUnit>(WasteUnit.KG);
  const [mfgDate, setMfgDate] = useState(getTodayDateString());
  const [expiryDate, setExpiryDate] = useState(addDaysToToday(30));

  // Shared fields (Action selection: ONLY Track or Remind + optional photo)
  const [actionMode, setActionMode] = useState<FoodActionMode>(FoodActionMode.REMIND);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadedImageUrl, setUploadedImageUrl] = useState('');
  const [photoStatus, setPhotoStatus] = useState<PhotoUploadStatus>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [photoError, setPhotoError] = useState('');
  const [photoMeta, setPhotoMeta] = useState<{
    originalBytes: number;
    compressedBytes: number;
    deduplicated: boolean;
  } | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState('');

  const lastOptimizedRef = useRef<OptimizedImageResult | null>(null);
  const activeUploadPromiseRef = useRef<Promise<string> | null>(null);
  const uploadAttemptIdRef = useRef(0);
  const objectPreviewUrlRef = useRef<string | null>(null);

  const revokeObjectPreview = () => {
    if (objectPreviewUrlRef.current) {
      URL.revokeObjectURL(objectPreviewUrlRef.current);
      objectPreviewUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeObjectPreview();
    };
  }, []);

  const isShortTerm = foodTerm === FoodTerm.SHORT_TERM;

  const freshnessPreview = useMemo(() => {
    if (isShortTerm) {
      return getShortTermFreshness(preparedDate, preparedTime, shortTermCategory);
    }
    return getExpiryInfo(expiryDate);
  }, [isShortTerm, preparedDate, preparedTime, shortTermCategory, expiryDate]);

  const handleSelectTerm = (nextTerm: FoodTerm) => {
    setFoodTerm(nextTerm);
    setError('');
  };

  const resetPhotoState = () => {
    uploadAttemptIdRef.current += 1;
    revokeObjectPreview();
    lastOptimizedRef.current = null;
    activeUploadPromiseRef.current = null;
    setPreviewUrl('');
    setUploadedImageUrl('');
    setPhotoStatus('idle');
    setUploadProgress(0);
    setPhotoError('');
    setPhotoMeta(null);
  };

  const beginBackgroundUpload = (
    optimized: OptimizedImageResult,
    attemptId: number,
    forceRetry = false
  ): Promise<string> => {
    setPhotoStatus('uploading');
    setPhotoError('');
    setUploadProgress(15);

    const uploadTask = uploadOptimizedFoodImage(
      userId,
      optimized,
      (pct) => {
        if (uploadAttemptIdRef.current === attemptId) {
          setUploadProgress(pct);
        }
      },
      { forceRetry }
    )
      .then((result) => {
        if (uploadAttemptIdRef.current === attemptId) {
          setUploadedImageUrl(result.url);
          setUploadProgress(100);
          setPhotoStatus('ready');
          setPhotoMeta({
            originalBytes: optimized.originalBytes,
            compressedBytes: optimized.compressedBytes,
            deduplicated: result.deduplicated,
          });
        }
        return result.url;
      })
      .catch((err) => {
        const message =
          err instanceof Error
            ? err.message
            : 'Photo upload failed. Please tap Retry Upload to try again.';
        if (uploadAttemptIdRef.current === attemptId) {
          setPhotoStatus('error');
          setPhotoError(message);
        }
        throw new Error(message);
      })
      .finally(() => {
        if (uploadAttemptIdRef.current === attemptId) {
          activeUploadPromiseRef.current = null;
        }
      });

    activeUploadPromiseRef.current = uploadTask;
    return uploadTask;
  };

  const handleProcessAndUploadPhoto = (source: Blob) => {
    setError('');
    setPhotoError('');

    const attemptId = uploadAttemptIdRef.current + 1;
    uploadAttemptIdRef.current = attemptId;

    // Show instant local preview immediately without waiting for compression/upload
    revokeObjectPreview();
    const instantUrl = URL.createObjectURL(source);
    objectPreviewUrlRef.current = instantUrl;
    setPreviewUrl(instantUrl);
    setUploadedImageUrl('');
    setPhotoStatus('optimizing');
    setUploadProgress(8);
    setPhotoMeta({
      originalBytes: source.size,
      compressedBytes: source.size,
      deduplicated: false,
    });

    const pipelinePromise = (async () => {
      try {
        const optimized = await optimizeImageBlob(source, 800, 95000);
        if (uploadAttemptIdRef.current !== attemptId) return '';

        // Switch preview to lightweight compressed image and release raw blob memory
        revokeObjectPreview();
        setPreviewUrl(optimized.dataUrl);
        setPhotoMeta({
          originalBytes: optimized.originalBytes,
          compressedBytes: optimized.compressedBytes,
          deduplicated: false,
        });

        // Deduplicate if the user picked the exact same image already ready
        if (
          lastOptimizedRef.current?.hash === optimized.hash &&
          photoStatus === 'ready' &&
          uploadedImageUrl
        ) {
          setUploadProgress(100);
          setPhotoStatus('ready');
          setPhotoMeta({
            originalBytes: optimized.originalBytes,
            compressedBytes: optimized.compressedBytes,
            deduplicated: true,
          });
          return uploadedImageUrl;
        }

        lastOptimizedRef.current = optimized;
        return await beginBackgroundUpload(optimized, attemptId, false);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Could not process that image file. Please try another photo.';
        if (uploadAttemptIdRef.current === attemptId) {
          setPhotoStatus('error');
          setPhotoError(message);
        }
        throw new Error(message);
      }
    })();

    activeUploadPromiseRef.current = pipelinePromise;
    // Prevent unhandled rejection while uploading in the background; UI displays error + Retry
    void pipelinePromise.catch(() => {});
  };

  const handleRetryPhotoUpload = () => {
    const optimized = lastOptimizedRef.current;
    if (!optimized) {
      galleryInputRef.current?.click();
      return;
    }
    const attemptId = uploadAttemptIdRef.current + 1;
    uploadAttemptIdRef.current = attemptId;
    const retryPromise = beginBackgroundUpload(optimized, attemptId, true);
    void retryPromise.catch(() => {});
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    if (cameraFileInputRef.current) cameraFileInputRef.current.value = '';
    handleProcessAndUploadPhoto(file);
  };

  const resolveImageForSubmit = async (): Promise<{ ok: boolean; url: string }> => {
    if (photoStatus === 'idle') {
      return { ok: true, url: '' };
    }
    if (photoStatus === 'error') {
      setError('Your photo failed to upload. Tap "Retry Upload" or remove the photo before saving.');
      return { ok: false, url: '' };
    }
    if (photoStatus === 'ready' && uploadedImageUrl) {
      return { ok: true, url: uploadedImageUrl };
    }
    if (activeUploadPromiseRef.current) {
      try {
        const url = await activeUploadPromiseRef.current;
        return { ok: true, url };
      } catch {
        setError('Photo upload did not complete. Tap "Retry Upload" or remove the photo to continue.');
        return { ok: false, url: '' };
      }
    }
    return { ok: true, url: uploadedImageUrl };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedName = foodName.trim();
    if (!trimmedName) {
      setError('Please enter the food name.');
      return;
    }

    if (isShortTerm) {
      if (!preparedDate) {
        setError('Please select the prepared date.');
        return;
      }

      setIsSubmitting(true);
      try {
        const imageResult = await resolveImageForSubmit();
        if (!imageResult.ok) return;

        const computedExpiresAt = computeShortTermExpiresAtMs(
          preparedDate,
          preparedTime,
          shortTermCategory
        );

        await onSubmitReport({
          userId,
          foodName: trimmedName.slice(0, 120),
          category: shortTermCategory,
          foodTerm: FoodTerm.SHORT_TERM,
          actionMode,
          preparedTime,
          preparedDate,
          expiresAtMs: computedExpiresAt,
          quantity: 0,
          unit: WasteUnit.PORTIONS,
          date: getTodayDateString(),
          mfgDate: '',
          expiryDate: '',
          location: '',
          reason: WasteReason.OTHER,
          description: '',
          imageUrl: imageResult.url,
          status:
            freshnessPreview?.status === FreshnessStatus.EXPIRED
              ? WasteStatus.WASTED
              : WasteStatus.REPORTED,
        });

        setSubmittedNotice(
          `${trimmedName} added (${preparedTime}, ${formatCalendarDate(preparedDate)}) — ${freshnessPreview?.label || 'tracking active'}.`
        );
        setFoodName('');
        setPreparedDate(getTodayDateString());
        setPreparedTime(getDefaultPreparedTimeSlot());
        resetPhotoState();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Long-Term Validation
    const parsedQty = parseFloat(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0 || parsedQty > 100000) {
      setError('Please enter a valid quantity greater than 0.');
      return;
    }
    if (!mfgDate) {
      setError('Please enter the manufactured date.');
      return;
    }
    if (!expiryDate) {
      setError('Please enter the expiry date.');
      return;
    }
    if (expiryDate < mfgDate) {
      setError('Expiry date cannot be earlier than the manufactured date.');
      return;
    }

    setIsSubmitting(true);
    try {
      const imageResult = await resolveImageForSubmit();
      if (!imageResult.ok) return;

      await onSubmitReport({
        userId,
        foodName: trimmedName.slice(0, 120),
        category: longTermCategory,
        foodTerm: FoodTerm.LONG_TERM,
        actionMode,
        preparedTime: '',
        preparedDate: '',
        quantity: parsedQty,
        unit,
        date: getTodayDateString(),
        mfgDate,
        expiryDate,
        location: '',
        reason: WasteReason.OTHER,
        description: '',
        imageUrl: imageResult.url,
        status:
          freshnessPreview?.status === FreshnessStatus.EXPIRED
            ? WasteStatus.WASTED
            : WasteStatus.REPORTED,
      });

      setSubmittedNotice(
        `${trimmedName} (${parsedQty} ${unit}) saved — ${freshnessPreview?.label || `expires ${formatCalendarDate(expiryDate)}`}.`
      );
      setFoodName('');
      setQuantity('');
      setMfgDate(getTodayDateString());
      setExpiryDate(addDaysToToday(30));
      resetPhotoState();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="pt-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Add Food Entry
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
          Register freshly prepared short-term food or long-term stored items with automatic expiry
          tracking and reminders.
        </p>
      </header>

      {submittedNotice && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 text-sm text-emerald-900 dark:text-emerald-200"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>{submittedNotice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white dark:bg-zinc-900 rounded-3xl p-5 sm:p-6 border border-zinc-200/80 dark:border-zinc-800 space-y-5"
      >
        {/* Short-Term vs Long-Term Selector */}
        <div>
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
            Food Type *
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectTerm(FoodTerm.SHORT_TERM)}
              className={`p-3.5 rounded-2xl border text-left transition-colors ${
                isShortTerm
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500'
                  : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <Clock
                  className={`w-4 h-4 shrink-0 ${
                    isShortTerm
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                />
                <span className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                  Short-Term Food
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-snug">
                Cooked meals, catering food, hotel food &amp; milk
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSelectTerm(FoodTerm.LONG_TERM)}
              className={`p-3.5 rounded-2xl border text-left transition-colors ${
                !isShortTerm
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500'
                  : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <Package
                  className={`w-4 h-4 shrink-0 ${
                    !isShortTerm
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                />
                <span className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                  Long-Term Food
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-snug">
                Rice, wheat, grains, pulses &amp; packaged staples
              </p>
            </button>
          </div>
        </div>

        {/* Food Name */}
        <div>
          <label
            htmlFor="food-name"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
          >
            Food Name *
          </label>
          <input
            id="food-name"
            type="text"
            maxLength={120}
            value={foodName}
            onChange={(e) => setFoodName(e.target.value)}
            placeholder={
              isShortTerm
                ? 'e.g., Wedding Biryani, Hotel Dal Curry, Fresh Milk'
                : 'e.g., Basmati Rice, Whole Wheat Flour, Toor Dal'
            }
            className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        {/* SHORT-TERM ONLY FIELDS: Category, Prepared Time, Prepared Date */}
        {isShortTerm ? (
          <>
            <div>
              <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Food Category *
              </span>
              <div className="flex flex-wrap gap-2">
                {SHORT_TERM_CATEGORIES.map((cat) => {
                  const active = shortTermCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setShortTermCategory(cat)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Prepared Time: Morning / Afternoon / Evening */}
            <div>
              <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Prepared Time *
              </span>
              <div className="grid grid-cols-3 gap-2">
                {PREPARED_TIME_SLOTS.map(({ value, label, hint, Icon }) => {
                  const active = preparedTime === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPreparedTime(value)}
                      className={`min-h-[56px] p-2.5 rounded-xl border text-center transition-colors flex flex-col items-center justify-center gap-0.5 ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 text-emerald-900 dark:text-emerald-200'
                          : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          active
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      />
                      <span className="text-xs font-bold whitespace-nowrap">{label}</span>
                      <span className="text-[10px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        {hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Prepared Date */}
            <div>
              <label
                htmlFor="food-prepared-date"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Prepared Date *
              </label>
              <input
                id="food-prepared-date"
                type="date"
                value={preparedDate}
                onChange={(e) => setPreparedDate(e.target.value)}
                className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </>
        ) : (
          /* LONG-TERM FIELDS: Category, Quantity, Unit, Manufactured Date, Expiry Date */
          <>
            <div>
              <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Food Category *
              </span>
              <div className="flex flex-wrap gap-2">
                {LONG_TERM_CATEGORIES.map((cat) => {
                  const active = longTermCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setLongTermCategory(cat)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity & Unit */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="food-quantity"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Quantity *
                </label>
                <input
                  id="food-quantity"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.01"
                  max="100000"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g., 5"
                  className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 tabular-nums placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="food-unit"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Unit *
                </label>
                <select
                  id="food-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as WasteUnit)}
                  className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {LONG_TERM_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Manufactured Date & Expiry Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="food-mfg-date"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Manufactured Date *
                </label>
                <input
                  id="food-mfg-date"
                  type="date"
                  value={mfgDate}
                  onChange={(e) => setMfgDate(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label
                  htmlFor="food-expiry-date"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Expiry Date *
                </label>
                <input
                  id="food-expiry-date"
                  type="date"
                  min={mfgDate || undefined}
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </>
        )}

        {/* Automatic Calculated Remaining Time & Freshness Status */}
        {freshnessPreview && (
          <div
            className={`flex items-start justify-between gap-3 px-4 py-3 rounded-2xl border text-xs leading-relaxed ${
              freshnessPreview.status === FreshnessStatus.EXPIRED
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                : freshnessPreview.status === FreshnessStatus.EXPIRING_SOON
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
                  : 'bg-emerald-50/75 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {freshnessPreview.status === FreshnessStatus.EXPIRED ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              ) : (
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-semibold tabular-nums text-sm">
                  {freshnessPreview.label}
                </div>
                <p className="mt-0.5 opacity-90">
                  {freshnessPreview.status === FreshnessStatus.EXPIRED
                    ? 'Past freshness window — this item will be shown separately under Expired Food and cannot be donated.'
                    : isShortTerm
                      ? `Calculated automatically from ${preparedTime} (${formatCalendarDate(preparedDate)}) for ${shortTermCategory}.`
                      : `Calculated dynamically from today until ${formatCalendarDate(expiryDate)}.`}
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 ${
                freshnessPreview.status === FreshnessStatus.EXPIRED
                  ? 'bg-rose-600 text-white'
                  : freshnessPreview.status === FreshnessStatus.EXPIRING_SOON
                    ? 'bg-amber-600 text-white'
                    : 'bg-emerald-700 text-white dark:bg-emerald-600'
              }`}
            >
              {freshnessPreview.status}
            </span>
          </div>
        )}

        {/* Food Action Selection: ONLY Track and Remind */}
        <div>
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
            What would you like to do with this food?
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setActionMode(FoodActionMode.TRACK)}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left transition-colors flex items-center gap-2.5 ${
                actionMode === FoodActionMode.TRACK
                  ? 'bg-emerald-700 border-emerald-700 text-white dark:bg-emerald-600 dark:border-emerald-600'
                  : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold leading-tight whitespace-nowrap">
                  Track
                </div>
                <div
                  className={`text-[11px] leading-tight mt-0.5 truncate ${
                    actionMode === FoodActionMode.TRACK
                      ? 'text-emerald-100'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Log &amp; monitor freshness
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActionMode(FoodActionMode.REMIND)}
              className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left transition-colors flex items-center gap-2.5 ${
                actionMode === FoodActionMode.REMIND
                  ? 'bg-emerald-700 border-emerald-700 text-white dark:bg-emerald-600 dark:border-emerald-600'
                  : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <Bell className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold leading-tight whitespace-nowrap">
                  Remind
                </div>
                <div
                  className={`text-[11px] leading-tight mt-0.5 truncate ${
                    actionMode === FoodActionMode.REMIND
                      ? 'text-emerald-100'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Alert before expiry
                </div>
              </div>
            </button>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
            Want to donate this food later? You can select any fresh tracked food from the Donation
            tab.
          </p>
        </div>

        {/* Optional Food Photo (Camera or Gallery) */}
        <div>
          <span className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
            Food Photo (Optional)
          </span>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleImagePick}
            className="hidden"
          />
          <input
            ref={cameraFileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleImagePick}
            className="hidden"
          />

          {!previewUrl ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsCameraOpen(true)}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-emerald-600 dark:hover:border-emerald-500 bg-zinc-50/70 dark:bg-zinc-950/60 flex items-center justify-center gap-2 text-zinc-700 dark:text-zinc-300 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Take Photo</span>
              </button>

              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-emerald-600 dark:hover:border-emerald-500 bg-zinc-50/70 dark:bg-zinc-950/60 flex items-center justify-center gap-2 text-zinc-700 dark:text-zinc-300 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" />
                <span>Upload Photo</span>
              </button>
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              <div className="relative">
                <img
                  src={previewUrl}
                  alt="Captured food preview"
                  decoding="async"
                  className="w-full aspect-[16/10] object-cover"
                />
                <div className="absolute bottom-3 right-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCameraOpen(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900/80 backdrop-blur-sm text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-900/80 backdrop-blur-sm text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    Gallery
                  </button>
                  <button
                    type="button"
                    onClick={resetPhotoState}
                    aria-label="Remove uploaded image"
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-rose-600/90 backdrop-blur-sm text-white flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Asynchronous Background Upload Progress / Status / Retry Bar */}
              <div className="px-3.5 py-2.5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-2">
                {(photoStatus === 'optimizing' || photoStatus === 'uploading') && (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        {photoStatus === 'optimizing'
                          ? 'Compressing photo...'
                          : 'Uploading in background...'}
                      </span>
                      <span className="font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {uploadProgress}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-200 ${
                          uploadProgress >= 95
                            ? 'w-full'
                            : uploadProgress >= 80
                              ? 'w-5/6'
                              : uploadProgress >= 65
                                ? 'w-3/4'
                                : uploadProgress >= 50
                                  ? 'w-1/2'
                                  : uploadProgress >= 30
                                    ? 'w-1/3'
                                    : uploadProgress >= 15
                                      ? 'w-1/6'
                                      : 'w-1/12'
                        }`}
                      />
                    </div>
                  </>
                )}

                {photoStatus === 'ready' && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {photoMeta?.deduplicated ? 'Reused uploaded photo' : 'Photo ready'}
                    </span>
                    {photoMeta && (
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {photoMeta.originalBytes > photoMeta.compressedBytes
                          ? `${formatFileSize(photoMeta.originalBytes)} → ${formatFileSize(photoMeta.compressedBytes)}`
                          : formatFileSize(photoMeta.compressedBytes)}
                      </span>
                    )}
                  </div>
                )}

                {photoStatus === 'error' && (
                  <div className="flex items-center justify-between gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-rose-700 dark:text-rose-300 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {photoError || 'Photo upload failed.'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handleRetryPhotoUpload}
                      className="min-h-[32px] px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retry Upload
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-[54px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 active:scale-[0.99] text-white font-display font-semibold text-[15px] shadow-sm shadow-emerald-900/15 transition-all inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>
            {isSubmitting
              ? photoStatus === 'optimizing' || photoStatus === 'uploading'
                ? 'Finishing photo upload...'
                : 'Saving...'
              : actionMode === FoodActionMode.REMIND
                ? 'Save & Set Expiry Reminder'
                : 'Save Food Entry'}
          </span>
        </button>
      </form>

      <CameraCaptureModal
        open={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(blob) => handleProcessAndUploadPhoto(blob)}
        onFallbackFilePick={() => cameraFileInputRef.current?.click()}
      />
    </div>
  );
};
