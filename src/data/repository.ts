import {
  DashboardStats,
  DonationOffer,
  DonationOfferStatus,
  DonationTrackingStatus,
  FoodCategory,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  PreparedTimeSlot,
  TimeFilter,
  WasteStatus,
  WasteUnit,
} from '../model/types';

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function daysAgoDateString(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalDate(d);
}

export function getTodayDateString(): string {
  return daysAgoDateString(0);
}

export function addDaysToToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

export function getFoodTermLabel(foodTerm?: FoodTerm): string {
  return foodTerm === FoodTerm.LONG_TERM ? 'Long-Term' : 'Short-Term';
}

export function convertToKg(quantity: number, unit: WasteUnit): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  switch (unit) {
    case WasteUnit.KG:
      return quantity;
    case WasteUnit.G:
      return quantity / 1000;
    case WasteUnit.LBS:
      return quantity * 0.453592;
    case WasteUnit.PORTIONS:
      return quantity * 0.35;
    case WasteUnit.PACKETS:
      return quantity * 0.5;
    case WasteUnit.BAGS:
      return quantity * 5;
    case WasteUnit.LITERS:
      return quantity;
    default:
      return quantity;
  }
}

export function formatWeight(kg: number, displayUnit: 'kg' | 'lbs' = 'kg'): string {
  const value = displayUnit === 'lbs' ? kg * 2.20462 : kg;
  const unitLabel = displayUnit === 'lbs' ? 'lbs' : 'kg';
  if (value === 0) return `0 ${unitLabel}`;
  if (value < 10) return `${Number(value.toFixed(1))} ${unitLabel}`;
  return `${Math.round(value * 10) / 10} ${unitLabel}`;
}

export function formatQuantity(quantity: number, unit: WasteUnit): string {
  if (!Number.isFinite(quantity) || quantity <= 0) return '';
  const cleanQty = Number.isInteger(quantity)
    ? String(quantity)
    : String(Number(quantity.toFixed(2)));
  return `${cleanQty} ${unit}`;
}

export function formatRelativeDate(dateStr: string): string {
  const today = daysAgoDateString(0);
  const yesterday = daysAgoDateString(1);
  if (dateStr === today) return 'Today';
  if (dateStr === yesterday) return 'Yesterday';

  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((todayMid.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays > 1 && diffDays <= 7) {
    return `${diffDays} days ago`;
  }
  return target.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatCalendarDate(dateStr?: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// =============================================================================
// Dynamic Freshness & Expiry Time Calculations (Short-Term & Long-Term)
// =============================================================================

export type ExpiryState = 'expired' | 'today' | 'soon' | 'fresh';

export interface ExpiryInfo {
  state: ExpiryState;
  status: FreshnessStatus;
  daysLeft: number;
  hoursLeft: number;
  label: string;
  shortLabel: string;
  isSafeToDonate: boolean;
}

export function getShortTermShelfLifeHours(category: FoodCategory): number {
  switch (category) {
    case FoodCategory.CATERING_FOOD:
    case FoodCategory.COOKED_FOOD:
    case FoodCategory.HOTEL_FOOD:
    case FoodCategory.MEAT:
      return 12;
    case FoodCategory.MILK:
    case FoodCategory.DAIRY:
      return 24;
    case FoodCategory.BAKERY:
    case FoodCategory.BREAD:
    case FoodCategory.VEGETABLES:
    case FoodCategory.FRUITS:
      return 36;
    default:
      return 12;
  }
}

export function getPreparedSlotStartHour(slot?: PreparedTimeSlot | ''): number {
  switch (slot) {
    case PreparedTimeSlot.MORNING:
      return 8;
    case PreparedTimeSlot.AFTERNOON:
      return 13;
    case PreparedTimeSlot.EVENING:
      return 19;
    default:
      return 10;
  }
}

export function computeShortTermExpiresAtMs(
  preparedDate: string,
  preparedTime: PreparedTimeSlot | '',
  category: FoodCategory
): number {
  const [y, m, d] = preparedDate.split('-').map(Number);
  const baseDate =
    y && m && d ? new Date(y, m - 1, d, getPreparedSlotStartHour(preparedTime), 0, 0, 0) : new Date();
  const shelfLifeHours = getShortTermShelfLifeHours(category);
  return baseDate.getTime() + shelfLifeHours * 60 * 60 * 1000;
}

export function getShortTermFreshness(
  preparedDate?: string,
  preparedTime?: PreparedTimeSlot | '',
  category: FoodCategory = FoodCategory.COOKED_FOOD,
  expiresAtMs?: number,
  nowMs: number = Date.now()
): ExpiryInfo | null {
  let targetExpiryMs = expiresAtMs;
  if (!targetExpiryMs || !Number.isFinite(targetExpiryMs)) {
    if (!preparedDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(preparedDate)) {
      return null;
    }
    targetExpiryMs = computeShortTermExpiresAtMs(preparedDate, preparedTime || '', category);
  }

  const diffMs = targetExpiryMs - nowMs;
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = diffHours / 24;

  if (diffMs <= 0) {
    const overdueHours = Math.max(1, Math.round(Math.abs(diffHours)));
    const overdueDays = Math.floor(overdueHours / 24);
    const label =
      overdueDays >= 1
        ? overdueDays === 1
          ? 'Expired 1 day ago'
          : `Expired ${overdueDays} days ago`
        : overdueHours === 1
          ? 'Expired 1 hour ago'
          : `Expired ${overdueHours} hours ago`;
    return {
      state: 'expired',
      status: FreshnessStatus.EXPIRED,
      daysLeft: -Math.max(1, Math.ceil(Math.abs(diffDays))),
      hoursLeft: -overdueHours,
      label,
      shortLabel: label,
      isSafeToDonate: false,
    };
  }

  const totalMins = Math.ceil(diffMs / 60000);
  const wholeHours = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;

  let remainingText: string;
  if (wholeHours < 1) {
    remainingText = `${totalMins} ${totalMins === 1 ? 'min' : 'mins'} remaining`;
  } else if (wholeHours < 24) {
    remainingText =
      wholeHours <= 3 && remMins >= 15
        ? `${wholeHours}h ${remMins}m remaining`
        : `${wholeHours} ${wholeHours === 1 ? 'hour' : 'hours'} remaining`;
  } else {
    const wholeDays = Math.floor(wholeHours / 24);
    const remHrs = wholeHours % 24;
    remainingText =
      remHrs > 0
        ? `${wholeDays}d ${remHrs}h remaining`
        : `${wholeDays} ${wholeDays === 1 ? 'day' : 'days'} remaining`;
  }

  const soonThresholdHours = getShortTermShelfLifeHours(category) <= 12 ? 4 : 8;
  if (diffHours <= soonThresholdHours) {
    return {
      state: diffHours <= 2 ? 'today' : 'soon',
      status: FreshnessStatus.EXPIRING_SOON,
      daysLeft: 0,
      hoursLeft: Math.max(1, Math.ceil(diffHours)),
      label: remainingText,
      shortLabel: remainingText,
      isSafeToDonate: true,
    };
  }

  return {
    state: 'fresh',
    status: FreshnessStatus.FRESH,
    daysLeft: Math.ceil(diffDays),
    hoursLeft: Math.ceil(diffHours),
    label: remainingText,
    shortLabel: remainingText,
    isSafeToDonate: true,
  };
}

function formatDynamicLongTermRemaining(todayMid: Date, expiryMid: Date, daysLeft: number): string {
  if (daysLeft < 0) {
    const overdue = Math.abs(daysLeft);
    if (overdue === 1) return 'Expired yesterday';
    if (overdue < 30) return `Expired ${overdue} days ago`;
    const overdueMonths = Math.floor(overdue / 30);
    return overdueMonths === 1
      ? 'Expired 1 month ago'
      : `Expired ${overdueMonths} months ago`;
  }

  if (daysLeft === 0) return 'Expires today';
  if (daysLeft === 1) return '1 day remaining';
  if (daysLeft < 30) return `${daysLeft} days remaining`;

  // Compute accurate calendar month / year difference from today -> expiry
  let months =
    (expiryMid.getFullYear() - todayMid.getFullYear()) * 12 +
    (expiryMid.getMonth() - todayMid.getMonth());
  let remDays = expiryMid.getDate() - todayMid.getDate();

  if (remDays < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(
      expiryMid.getFullYear(),
      expiryMid.getMonth(),
      0
    ).getDate();
    remDays += prevMonthLastDay;
  }

  if (months < 1) {
    return `${daysLeft} days remaining`;
  }

  if (months >= 12) {
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    const yearLabel = years === 1 ? '1 year' : `${years} years`;
    if (remMonths === 0) return `${yearLabel} remaining`;
    const monthLabel = remMonths === 1 ? '1 month' : `${remMonths} months`;
    return `${yearLabel}, ${monthLabel} remaining`;
  }

  const monthLabel = months === 1 ? '1 month' : `${months} months`;
  if (remDays <= 3) {
    return `${monthLabel} remaining`;
  }
  return `${monthLabel}, ${remDays} ${remDays === 1 ? 'day' : 'days'} remaining`;
}

export function getExpiryInfo(expiryDate?: string, nowDate: Date = new Date()): ExpiryInfo | null {
  if (!expiryDate || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(expiryDate)) return null;
  const [y, m, d] = expiryDate.split('-').map(Number);
  if (!y || !m || !d) return null;

  const todayMid = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const expiryMid = new Date(y, m - 1, d);
  const daysLeft = Math.round((expiryMid.getTime() - todayMid.getTime()) / (1000 * 60 * 60 * 24));
  const dynamicText = formatDynamicLongTermRemaining(todayMid, expiryMid, daysLeft);

  if (daysLeft < 0) {
    return {
      state: 'expired',
      status: FreshnessStatus.EXPIRED,
      daysLeft,
      hoursLeft: daysLeft * 24,
      label: dynamicText,
      shortLabel: dynamicText,
      isSafeToDonate: false,
    };
  }
  if (daysLeft === 0) {
    return {
      state: 'today',
      status: FreshnessStatus.EXPIRING_SOON,
      daysLeft: 0,
      hoursLeft: 12,
      label: dynamicText,
      shortLabel: dynamicText,
      isSafeToDonate: true,
    };
  }
  if (daysLeft <= 14) {
    return {
      state: 'soon',
      status: FreshnessStatus.EXPIRING_SOON,
      daysLeft,
      hoursLeft: daysLeft * 24,
      label: dynamicText,
      shortLabel: dynamicText,
      isSafeToDonate: true,
    };
  }
  return {
    state: 'fresh',
    status: FreshnessStatus.FRESH,
    daysLeft,
    hoursLeft: daysLeft * 24,
    label: dynamicText,
    shortLabel: dynamicText,
    isSafeToDonate: true,
  };
}

export function getFoodFreshness(
  item: Pick<
    FoodWasteReport,
    'foodTerm' | 'category' | 'preparedDate' | 'preparedTime' | 'expiresAtMs' | 'expiryDate' | 'date'
  >
): ExpiryInfo | null {
  if (item.foodTerm === FoodTerm.SHORT_TERM) {
    if (item.expiresAtMs || item.preparedDate) {
      return getShortTermFreshness(
        item.preparedDate || item.date,
        item.preparedTime || '',
        item.category,
        item.expiresAtMs
      );
    }
    if (item.expiryDate) {
      return getExpiryInfo(item.expiryDate);
    }
    return getShortTermFreshness(item.date, '', item.category);
  }
  return getExpiryInfo(item.expiryDate);
}

export function getDonationTrackingStatus(
  report: FoodWasteReport,
  donation?: DonationOffer
): DonationTrackingStatus | null {
  if (donation && donation.status !== DonationOfferStatus.CANCELLED) {
    if (donation.status === DonationOfferStatus.PICKED_UP) {
      return DonationTrackingStatus.DONATED;
    }
    return DonationTrackingStatus.REQUESTED;
  }

  if (report.status === WasteStatus.DONATED) {
    return DonationTrackingStatus.DONATED;
  }

  if (
    report.status === WasteStatus.CONSUMED ||
    report.status === WasteStatus.COMPLETED ||
    report.status === WasteStatus.RECYCLED ||
    report.status === WasteStatus.WASTED
  ) {
    return null;
  }

  const freshness = getFoodFreshness(report);
  if (freshness && !freshness.isSafeToDonate) {
    return null;
  }
  return DonationTrackingStatus.AVAILABLE;
}

export function isReportEligibleForDonation(
  report: FoodWasteReport,
  activeDonation?: DonationOffer
): boolean {
  if (activeDonation && activeDonation.status !== DonationOfferStatus.CANCELLED) {
    return false;
  }
  if (
    report.status === WasteStatus.DONATED ||
    report.status === WasteStatus.CONSUMED ||
    report.status === WasteStatus.COMPLETED ||
    report.status === WasteStatus.RECYCLED ||
    report.status === WasteStatus.WASTED
  ) {
    return false;
  }
  const freshness = getFoodFreshness(report);
  return !freshness || freshness.isSafeToDonate;
}

export function formatShortTermSummary(
  preparedTime?: PreparedTimeSlot | '',
  preparedDate?: string
): string {
  const parts: string[] = [];
  if (preparedTime) parts.push(`Prepared ${preparedTime}`);
  if (preparedDate) parts.push(formatCalendarDate(preparedDate));
  return parts.join(' · ') || 'Freshly prepared';
}

export function formatRelativeTimestamp(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function calculateDashboardStats(reports: FoodWasteReport[]): DashboardStats {
  let totalWasteKg = 0;
  let totalSavedKg = 0;
  let totalDonatedKg = 0;
  let activeTrackedCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let shortTermCount = 0;
  let longTermCount = 0;

  for (const report of reports) {
    const kg = convertToKg(report.quantity, report.unit);
    if (report.foodTerm === FoodTerm.LONG_TERM) {
      longTermCount += 1;
    } else {
      shortTermCount += 1;
    }

    const freshness = getFoodFreshness(report);

    if (report.status === WasteStatus.DONATED) {
      totalDonatedKg += kg;
      totalSavedKg += kg;
    } else if (
      report.status === WasteStatus.CONSUMED ||
      report.status === WasteStatus.RECYCLED ||
      report.status === WasteStatus.COMPLETED
    ) {
      totalSavedKg += kg;
    } else if (report.status === WasteStatus.WASTED || freshness?.status === FreshnessStatus.EXPIRED) {
      totalWasteKg += kg;
      expiredCount += 1;
    } else {
      activeTrackedCount += 1;
      if (freshness?.status === FreshnessStatus.EXPIRING_SOON) {
        expiringSoonCount += 1;
      }
    }
  }

  return {
    totalWasteKg: Number(totalWasteKg.toFixed(2)),
    totalSavedKg: Number(totalSavedKg.toFixed(2)),
    totalDonatedKg: Number(totalDonatedKg.toFixed(2)),
    activeTrackedCount,
    expiringSoonCount,
    expiredCount,
    shortTermCount,
    longTermCount,
    totalReports: reports.length,
  };
}

export function filterReportsByTime(
  reports: FoodWasteReport[],
  filter: TimeFilter
): FoodWasteReport[] {
  if (filter === TimeFilter.ALL) return reports;

  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  return reports.filter((report) => {
    const [y, m, d] = report.date.split('-').map(Number);
    if (!y || !m || !d) return true;
    const itemTime = new Date(y, m - 1, d).getTime();
    const diffDays = Math.floor((todayMid - itemTime) / (1000 * 60 * 60 * 24));

    if (filter === TimeFilter.TODAY) return diffDays === 0;
    if (filter === TimeFilter.THIS_WEEK) return diffDays >= 0 && diffDays <= 6;
    if (filter === TimeFilter.THIS_MONTH) return diffDays >= 0 && diffDays <= 30;
    return true;
  });
}

export interface OptimizedImageResult {
  blob: Blob;
  dataUrl: string;
  hash: string;
  mimeType: 'image/webp' | 'image/jpeg';
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

function fastStringHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  const step = Math.max(1, Math.floor(input.length / 4096));
  for (let i = 0; i < input.length; i += step) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `img_${(h2 >>> 0).toString(36)}_${(h1 >>> 0).toString(36)}_${input.length.toString(36)}`;
}

let cachedWebpSupport: boolean | null = null;
function supportsWebpEncode(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    cachedWebpSupport = c.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode compressed image'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not compress image'));
        }
      },
      mimeType,
      quality
    );
  });
}

async function decodeImageSource(
  source: Blob
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(source);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement + ObjectURL
    }
  }

  const objectUrl = URL.createObjectURL(source);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file'));
    };
    img.src = objectUrl;
  });
}

export async function optimizeImageBlob(
  source: Blob,
  maxDimension = 800,
  maxBytes = 95000
): Promise<OptimizedImageResult> {
  if (source.type && !source.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }

  const decoded = await decodeImageSource(source);
  try {
    let { width, height } = decoded;
    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }
    width = Math.max(1, width);
    height = Math.max(1, height);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.draw(ctx, width, height);

    const mimeType: 'image/webp' | 'image/jpeg' = supportsWebpEncode()
      ? 'image/webp'
      : 'image/jpeg';

    // Keep good visual quality while targeting compact payload
    let quality = 0.78;
    let blob = await canvasToBlob(canvas, mimeType, quality);

    if (blob.size > maxBytes) {
      quality = 0.66;
      blob = await canvasToBlob(canvas, mimeType, quality);
    }

    if (blob.size > maxBytes) {
      const scale = Math.min(0.85, Math.sqrt(maxBytes / blob.size));
      canvas.width = Math.max(240, Math.round(width * scale));
      canvas.height = Math.max(240, Math.round(height * scale));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      decoded.draw(ctx, canvas.width, canvas.height);
      blob = await canvasToBlob(canvas, mimeType, 0.64);
      width = canvas.width;
      height = canvas.height;
    }

    const dataUrl = await blobToDataUrl(blob);
    const hash = fastStringHash(dataUrl);

    return {
      blob,
      dataUrl,
      hash,
      mimeType,
      originalBytes: source.size,
      compressedBytes: blob.size,
      width,
      height,
    };
  } finally {
    decoded.cleanup();
  }
}

export async function compressImageFile(
  file: File,
  maxDimension = 800,
  maxChars = 128000
): Promise<string> {
  const maxBytes = Math.floor(maxChars * 0.72);
  const result = await optimizeImageBlob(file, maxDimension, maxBytes);
  return result.dataUrl;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function exportReportsAsCsv(reports: FoodWasteReport[]): void {
  const headers = [
    'Food Name',
    'Shelf Life Type',
    'Category',
    'Action Mode',
    'Prepared Time',
    'Prepared Date',
    'Quantity',
    'Unit',
    'MFG Date',
    'Expiry Date',
    'Freshness Status',
    'Remaining Time',
    'Status',
    'Date Logged',
  ];
  const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const rows = reports.map((r) => {
    const freshness = getFoodFreshness(r);
    return [
      r.foodName,
      getFoodTermLabel(r.foodTerm),
      r.category,
      r.actionMode || 'Track',
      r.foodTerm === FoodTerm.SHORT_TERM ? r.preparedTime || '' : '',
      r.foodTerm === FoodTerm.SHORT_TERM ? r.preparedDate || '' : '',
      r.foodTerm === FoodTerm.LONG_TERM ? r.quantity : '',
      r.foodTerm === FoodTerm.LONG_TERM ? r.unit : '',
      r.foodTerm === FoodTerm.LONG_TERM ? r.mfgDate || '' : '',
      r.foodTerm === FoodTerm.LONG_TERM ? r.expiryDate || '' : '',
      freshness?.status || '',
      freshness?.label || '',
      r.status,
      r.date,
    ]
      .map(escapeCsv)
      .join(',');
  });
  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `food-waste-reports-${getTodayDateString()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
