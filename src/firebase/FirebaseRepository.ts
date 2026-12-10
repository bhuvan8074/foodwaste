import {
  User as FirebaseAuthUser,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable, uploadString } from 'firebase/storage';
import { auth, db, googleProvider, handleFirestoreError, OperationType, storage } from '../firebase';
import {
  AppNotification,
  AppSettings,
  DonationOffer,
  DonationOfferStatus,
  FoodActionMode,
  FoodCategory,
  FoodTerm,
  FoodWasteReport,
  FreshnessStatus,
  NotificationType,
  PreparedTimeSlot,
  User,
  UserRole,
  WasteReason,
  WasteStatus,
  WasteUnit,
} from '../model/types';
import {
  computeShortTermExpiresAtMs,
  formatQuantity,
  formatShortTermSummary,
  getFoodFreshness,
  getFoodTermLabel,
  getTodayDateString,
  OptimizedImageResult,
} from '../data/repository';
import type { RegisterPayload } from '../screens/RegisterScreen';
import type { SubmitFoodReportPayload } from '../screens/ReportScreen';

const LOCAL_PHOTO_CACHE_PREFIX = 'fwms_photo_';
const UPLOADED_HASH_CACHE_PREFIX = 'fwms_img_hash_';
const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const VALID_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const STORAGE_TIMEOUT_MS = 2500;
const STORAGE_STALL_TIMEOUT_MS = 3500;
const STORAGE_TOTAL_TIMEOUT_MS = 12000;
const MAX_IMAGE_CHARS = 175000;

let storageUnavailableForSession = false;
let pendingGoogleRole: UserRole = 'provider';

interface PendingRegistration {
  name: string;
  role: UserRole;
  organizationName: string;
  phone: string;
  location: string;
}

export interface DonationRequestDetails {
  pickupLocation: string;
  contactPhone: string;
  notes: string;
}

export interface AcceptorClaimDetails {
  acceptorName: string;
  contactPerson: string;
  phone: string;
  location: string;
  notes?: string;
}

export interface UploadedPhotoResult {
  url: string;
  hash: string;
  deduplicated: boolean;
  viaCloudStorage: boolean;
}

const pendingRegistrations = new Map<string, PendingRegistration>();
const triggeredExpiryNotifKeys = new Set<string>();
const memoryPhotoCache = new Map<string, string>();
const uploadedHashUrlCache = new Map<string, string>();
const inFlightImageUploads = new Map<string, Promise<UploadedPhotoResult>>();

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Operation timed out')), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function clampString(val: string, maxLength: number): string {
  return val.trim().slice(0, maxLength);
}

function sanitizeImageValue(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed.slice(0, 2048);
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/.test(trimmed) && trimmed.length <= MAX_IMAGE_CHARS) {
    return trimmed;
  }
  return '';
}

function photoCacheKey(uid: string, reportId: string): string {
  return `${LOCAL_PHOTO_CACHE_PREFIX}${uid}_${reportId}`;
}

function cacheLocalPhoto(uid: string, reportId: string, dataUrl: string): void {
  const key = photoCacheKey(uid, reportId);
  memoryPhotoCache.set(key, dataUrl);
  try {
    localStorage.setItem(key, dataUrl);
  } catch {
    try {
      const photoKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LOCAL_PHOTO_CACHE_PREFIX)) {
          photoKeys.push(k);
        }
      }
      photoKeys.sort();
      for (const oldKey of photoKeys.slice(0, 3)) {
        localStorage.removeItem(oldKey);
      }
      localStorage.setItem(key, dataUrl);
    } catch {
      // Keep photo in memoryPhotoCache for the active session
    }
  }
}

function getCachedLocalPhoto(uid: string, reportId: string): string {
  const key = photoCacheKey(uid, reportId);
  const inMemory = memoryPhotoCache.get(key);
  if (inMemory) return inMemory;
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function removeCachedLocalPhoto(uid: string, reportId: string): void {
  const key = photoCacheKey(uid, reportId);
  memoryPhotoCache.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function clearUserLocalCache(uid?: string): void {
  if (uid) {
    for (const k of Array.from(memoryPhotoCache.keys())) {
      if (k.startsWith(`${LOCAL_PHOTO_CACHE_PREFIX}${uid}_`)) {
        memoryPhotoCache.delete(k);
      }
    }
  } else {
    memoryPhotoCache.clear();
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (uid && k.startsWith(`${LOCAL_PHOTO_CACHE_PREFIX}${uid}_`)) {
        keysToRemove.push(k);
      } else if (
        k.startsWith('fwms_users_') ||
        k.startsWith('fwms_reports_') ||
        k.startsWith('fwms_notifications_') ||
        k.startsWith('fwms_session_')
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function describeFoodItemForNotification(item: {
  foodName: string;
  foodTerm: FoodTerm;
  quantity: number;
  unit: WasteUnit;
  preparedTime?: PreparedTimeSlot | '';
  preparedDate?: string;
}): string {
  if (item.foodTerm === FoodTerm.SHORT_TERM) {
    const prep = formatShortTermSummary(item.preparedTime, item.preparedDate);
    return `${item.foodName} (${prep})`;
  }
  const qtyText = formatQuantity(item.quantity, item.unit);
  return qtyText ? `${item.foodName} (${qtyText})` : item.foodName;
}

export function mapAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console yet. Enable Email/Password under Firebase Console -> Authentication -> Sign-in method.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `This domain (${host}) is not authorized for Firebase sign-in yet. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase Authentication. Please check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

function getCachedUploadedUrl(uid: string, hash: string): string {
  const key = `${UPLOADED_HASH_CACHE_PREFIX}${uid}_${hash}`;
  const inMemory = uploadedHashUrlCache.get(key);
  if (inMemory) return inMemory;
  try {
    const fromSession = sessionStorage.getItem(key);
    if (fromSession) {
      uploadedHashUrlCache.set(key, fromSession);
      return fromSession;
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return '';
}

function setCachedUploadedUrl(uid: string, hash: string, url: string): void {
  const key = `${UPLOADED_HASH_CACHE_PREFIX}${uid}_${hash}`;
  uploadedHashUrlCache.set(key, url);
  try {
    // Only persist compact HTTP URLs in sessionStorage to keep storage light
    if (url.startsWith('http://') || url.startsWith('https://')) {
      sessionStorage.setItem(key, url);
    }
  } catch {
    // Keep in memory map
  }
}

export function validateContactPhone(phone: string): { valid: boolean; error?: string } {
  const trimmed = phone.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a contact number.' };
  }
  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Contact number can only contain digits, spaces, +, -, or parentheses.',
    };
  }
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 10 || digitsOnly.length > 15) {
    return {
      valid: false,
      error: 'Please enter a valid contact number with 10 to 15 digits.',
    };
  }
  if (/^(\d)\1+$/.test(digitsOnly)) {
    return {
      valid: false,
      error: 'Please enter a valid reachable contact number.',
    };
  }
  return { valid: true };
}

export async function uploadOptimizedFoodImage(
  uid: string,
  optimized: OptimizedImageResult,
  onProgress?: (percent: number) => void,
  options?: { forceRetry?: boolean }
): Promise<UploadedPhotoResult> {
  const forceRetry = Boolean(options?.forceRetry);
  const cacheKey = `${uid}:${optimized.hash}`;

  // 1. Deduplicate against previously uploaded identical images
  if (!forceRetry) {
    const cachedUrl = getCachedUploadedUrl(uid, optimized.hash);
    if (cachedUrl) {
      onProgress?.(100);
      return {
        url: cachedUrl,
        hash: optimized.hash,
        deduplicated: true,
        viaCloudStorage: cachedUrl.startsWith('http'),
      };
    }

    // 2. Join existing in-flight upload if the exact same image is currently uploading
    const existingInFlight = inFlightImageUploads.get(cacheKey);
    if (existingInFlight) {
      onProgress?.(55);
      const res = await existingInFlight;
      onProgress?.(100);
      return { ...res, deduplicated: true };
    }
  }

  // 3. Detect offline state immediately so user can retry when back online
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('No internet connection. Reconnect and tap Retry Upload.');
  }

  const cleanFallbackDataUrl = sanitizeImageValue(optimized.dataUrl);
  if (!cleanFallbackDataUrl) {
    throw new Error('Compressed photo is still too large. Please choose a smaller image.');
  }

  const runUpload = async (): Promise<UploadedPhotoResult> => {
    onProgress?.(15);

    if (storageUnavailableForSession) {
      onProgress?.(100);
      setCachedUploadedUrl(uid, optimized.hash, cleanFallbackDataUrl);
      return {
        url: cleanFallbackDataUrl,
        hash: optimized.hash,
        deduplicated: false,
        viaCloudStorage: false,
      };
    }

    const ext = optimized.mimeType === 'image/webp' ? 'webp' : 'jpg';
    // Content-addressed path prevents duplicate files in cloud storage
    const storagePath = `users/${uid}/food_photos/${optimized.hash}.${ext}`;
    const storageRef = ref(storage, storagePath);

    return new Promise<UploadedPhotoResult>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, optimized.blob, {
        contentType: optimized.mimeType,
        cacheControl: 'public,max-age=31536000,immutable',
      });

      let settled = false;
      let receivedBytes = false;

      const finishWithFallback = () => {
        if (settled) return;
        settled = true;
        storageUnavailableForSession = true;
        try {
          task.cancel();
        } catch {
          // Ignore cancel error
        }
        onProgress?.(100);
        setCachedUploadedUrl(uid, optimized.hash, cleanFallbackDataUrl);
        resolve({
          url: cleanFallbackDataUrl,
          hash: optimized.hash,
          deduplicated: false,
          viaCloudStorage: false,
        });
      };

      const stallTimer = window.setTimeout(() => {
        if (!receivedBytes && !settled) {
          // Storage bucket did not respond promptly; use optimized local-encoded image without stalling UI
          finishWithFallback();
        }
      }, STORAGE_STALL_TIMEOUT_MS);

      const totalTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            task.cancel();
          } catch {
            // Ignore
          }
          reject(new Error('Photo upload timed out. Please check your connection and retry.'));
        }
      }, STORAGE_TOTAL_TIMEOUT_MS);

      const clearTimers = () => {
        window.clearTimeout(stallTimer);
        window.clearTimeout(totalTimer);
      };

      task.on(
        'state_changed',
        (snapshot) => {
          if (settled) return;
          if (snapshot.bytesTransferred > 0) {
            receivedBytes = true;
          }
          if (snapshot.totalBytes > 0) {
            const pct = Math.min(
              92,
              Math.max(18, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 85) + 10)
            );
            onProgress?.(pct);
          }
        },
        (error) => {
          if (settled) return;
          clearTimers();
          const code = String((error as { code?: string })?.code || '');
          const isConfigOrAuthError =
            code === 'storage/unauthorized' ||
            code === 'storage/unauthenticated' ||
            code === 'storage/bucket-not-found' ||
            code === 'storage/project-not-found' ||
            code === 'storage/unknown';

          if (isConfigOrAuthError) {
            finishWithFallback();
            return;
          }

          settled = true;
          reject(
            new Error('Photo upload failed due to a network issue. Tap Retry Upload to try again.')
          );
        },
        () => {
          if (settled) return;
          void getDownloadURL(task.snapshot.ref)
            .then((downloadUrl) => {
              if (settled) return;
              clearTimers();
              settled = true;
              const cleanUrl = sanitizeImageValue(downloadUrl);
              if (!cleanUrl) {
                finishWithFallback();
                return;
              }
              setCachedUploadedUrl(uid, optimized.hash, cleanUrl);
              onProgress?.(100);
              resolve({
                url: cleanUrl,
                hash: optimized.hash,
                deduplicated: false,
                viaCloudStorage: true,
              });
            })
            .catch(() => {
              clearTimers();
              finishWithFallback();
            });
        }
      );
    });
  };

  const uploadPromise = runUpload().finally(() => {
    if (inFlightImageUploads.get(cacheKey) === uploadPromise) {
      inFlightImageUploads.delete(cacheKey);
    }
  });

  inFlightImageUploads.set(cacheKey, uploadPromise);
  return uploadPromise;
}

export async function uploadOrPersistImage(storagePath: string, imageInput: string): Promise<string> {
  const trimmed = imageInput.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return sanitizeImageValue(trimmed);
  }
  if (!trimmed.startsWith('data:image/')) {
    return '';
  }

  if (!storageUnavailableForSession) {
    try {
      const storageRef = ref(storage, storagePath);
      await withTimeout(uploadString(storageRef, trimmed, 'data_url'), STORAGE_TIMEOUT_MS);
      const url = await withTimeout(getDownloadURL(storageRef), STORAGE_TIMEOUT_MS);
      const cleanUrl = sanitizeImageValue(url);
      if (cleanUrl) return cleanUrl;
    } catch {
      storageUnavailableForSession = true;
    }
  }

  return sanitizeImageValue(trimmed);
}

export async function signInWithGoogle(preferredRole: UserRole = 'provider'): Promise<FirebaseAuthUser> {
  pendingGoogleRole = preferredRole;
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<FirebaseAuthUser> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmail(payload: RegisterPayload): Promise<FirebaseAuthUser> {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const safeName = clampString(payload.name, 120);
  pendingRegistrations.set(normalizedEmail, {
    name: safeName,
    role: payload.role === 'ashram' ? 'ashram' : 'provider',
    organizationName: clampString(payload.organizationName || '', 120),
    phone: clampString(payload.phone || '', 32),
    location: clampString(
      payload.location || (payload.role === 'ashram' ? 'Ashram Main Gate' : 'Main Kitchen'),
      120
    ),
  });
  try {
    const result = await createUserWithEmailAndPassword(auth, payload.email.trim(), payload.password);
    await updateProfile(result.user, { displayName: safeName }).catch(() => {
      // Non-blocking: Firestore profile uses pendingRegistrations immediately
    });
    await ensureUserProfile(result.user);
    return result.user;
  } catch (err) {
    pendingRegistrations.delete(normalizedEmail);
    throw err;
  }
}

export async function logoutFirebase(): Promise<void> {
  const prevUid = auth.currentUser?.uid;
  await signOut(auth);
  clearUserLocalCache(prevUid);
}

function mapUserDoc(uid: string, data: Record<string, unknown>, fbUser?: FirebaseAuthUser): User {
  const role: UserRole = data.role === 'ashram' ? 'ashram' : 'provider';
  return {
    id: uid,
    role,
    name: String(data.name || fbUser?.displayName || 'User'),
    organizationName: String(data.organizationName || ''),
    phone: String(data.phone || data.mobileNumber || ''),
    email: String(data.email || fbUser?.email || ''),
    passwordHash: '',
    location: String(data.location || (role === 'ashram' ? 'Ashram Main Gate' : 'Main Kitchen')),
    avatarUrl: String(data.avatarUrl || fbUser?.photoURL || ''),
    joinedAt: getTodayDateString(),
  };
}

export async function ensureUserProfile(
  fbUser: FirebaseAuthUser
): Promise<{ user: User; settings: AppSettings }> {
  clearUserLocalCache();
  const userPath = `users/${fbUser.uid}`;
  const userRef = doc(db, 'users', fbUser.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const data = snap.data() as Record<string, unknown>;
    return {
      user: mapUserDoc(fbUser.uid, data, fbUser),
      settings: {
        theme: data.theme === 'dark' ? 'dark' : 'light',
        displayUnit: data.displayUnit === 'lbs' ? 'lbs' : 'kg',
        dailyReminder: typeof data.dailyReminder === 'boolean' ? data.dailyReminder : true,
        donationAlerts: true,
      },
    };
  }

  const normalizedEmail = (fbUser.email || '').trim().toLowerCase();
  const pending = pendingRegistrations.get(normalizedEmail);
  if (pending) {
    pendingRegistrations.delete(normalizedEmail);
  }

  const resolvedRole: UserRole = pending ? pending.role : pendingGoogleRole;
  pendingGoogleRole = 'provider';

  const defaultSettings: AppSettings = {
    theme: 'light',
    displayUnit: 'kg',
    dailyReminder: true,
    donationAlerts: true,
  };

  const resolvedName = clampString(
    pending?.name || fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
    120
  );
  const resolvedOrg = clampString(
    pending?.organizationName || (resolvedRole === 'ashram' ? resolvedName : ''),
    120
  );
  const resolvedLocation = clampString(
    pending?.location || (resolvedRole === 'ashram' ? 'Ashram Main Gate' : 'Main Kitchen'),
    120
  );
  const resolvedPhone = clampString(pending?.phone || '', 32);
  const resolvedEmail = clampString(fbUser.email || 'user@example.com', 254);
  const resolvedAvatar = sanitizeImageValue(fbUser.photoURL || '');

  const newUser: User = {
    id: fbUser.uid,
    role: resolvedRole,
    name: resolvedName,
    organizationName: resolvedOrg,
    phone: resolvedPhone,
    email: resolvedEmail,
    passwordHash: '',
    location: resolvedLocation,
    avatarUrl: resolvedAvatar,
    joinedAt: getTodayDateString(),
  };

  if (VALID_ID_REGEX.test(fbUser.uid)) {
    try {
      await setDoc(userRef, {
        uid: fbUser.uid,
        role: resolvedRole,
        name: resolvedName,
        organizationName: resolvedOrg,
        phone: resolvedPhone,
        email: resolvedEmail,
        location: resolvedLocation,
        avatarUrl: resolvedAvatar,
        displayUnit: defaultSettings.displayUnit,
        theme: defaultSettings.theme,
        dailyReminder: defaultSettings.dailyReminder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  return { user: newUser, settings: defaultSettings };
}

export function subscribeToUserProfile(
  uid: string,
  onUpdate: (user: User, settings: AppSettings) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      const user = mapUserDoc(uid, data);
      const settings: AppSettings = {
        theme: data.theme === 'dark' ? 'dark' : 'light',
        displayUnit: data.displayUnit === 'lbs' ? 'lbs' : 'kg',
        dailyReminder: typeof data.dailyReminder === 'boolean' ? data.dailyReminder : true,
        donationAlerts: true,
      };
      onUpdate(user, settings);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

function mapDonationOfferDoc(id: string, data: Record<string, unknown>): DonationOffer {
  const rawStatus = String(data.status || DonationOfferStatus.AVAILABLE);
  const status: DonationOfferStatus =
    rawStatus === DonationOfferStatus.CLAIMED ||
    rawStatus === DonationOfferStatus.PICKED_UP ||
    rawStatus === DonationOfferStatus.CANCELLED
      ? (rawStatus as DonationOfferStatus)
      : DonationOfferStatus.AVAILABLE;

  const rawPreparedTime = String(data.preparedTime || '');
  const preparedTime: PreparedTimeSlot | '' =
    rawPreparedTime === PreparedTimeSlot.MORNING ||
    rawPreparedTime === PreparedTimeSlot.AFTERNOON ||
    rawPreparedTime === PreparedTimeSlot.EVENING
      ? (rawPreparedTime as PreparedTimeSlot)
      : '';

  return {
    id,
    providerId: String(data.providerId || ''),
    providerName: String(data.providerName || 'Food Provider'),
    contactPhone: String(data.contactPhone || ''),
    reportId: String(data.reportId || ''),
    foodName: String(data.foodName || ''),
    category: (data.category as FoodCategory) || FoodCategory.OTHER,
    foodTerm:
      data.foodTerm === FoodTerm.LONG_TERM ? FoodTerm.LONG_TERM : FoodTerm.SHORT_TERM,
    preparedTime,
    preparedDate: String(data.preparedDate || ''),
    expiresAtMs: typeof data.expiresAtMs === 'number' && data.expiresAtMs > 0 ? data.expiresAtMs : undefined,
    quantity: Number(data.quantity) || 0,
    unit: (data.unit as WasteUnit) || WasteUnit.KG,
    mfgDate: String(data.mfgDate || ''),
    expiryDate: String(data.expiryDate || ''),
    pickupLocation: String(data.pickupLocation || ''),
    notes: String(data.notes || ''),
    imageUrl: String(data.imageUrl || ''),
    status,
    ashramId: String(data.ashramId || ''),
    ashramName: String(data.ashramName || ''),
    acceptorContactName: String(data.acceptorContactName || ''),
    acceptorPhone: String(data.acceptorPhone || ''),
    acceptorLocation: String(data.acceptorLocation || ''),
    acceptorNotes: String(data.acceptorNotes || ''),
    createdAt: timestampToMs(data.createdAt),
    updatedAt: timestampToMs(data.updatedAt),
  };
}

export function subscribeToProviderDonations(
  providerUid: string,
  onUpdate: (donations: DonationOffer[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'donations';
  const q = query(collection(db, 'donations'), where('providerId', '==', providerUid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDonationOfferDoc(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToAvailableDonations(
  onUpdate: (donations: DonationOffer[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'donations';
  const q = query(
    collection(db, 'donations'),
    where('status', '==', DonationOfferStatus.AVAILABLE)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDonationOfferDoc(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToAshramDonations(
  ashramUid: string,
  onUpdate: (donations: DonationOffer[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'donations';
  const q = query(collection(db, 'donations'), where('ashramId', '==', ashramUid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) =>
        mapDonationOfferDoc(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToReports(
  uid: string,
  onUpdate: (reports: FoodWasteReport[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/reports`;
  const q = query(collection(db, 'users', uid, 'reports'), where('userId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: FoodWasteReport[] = snapshot.docs.map((d) => {
        const data = d.data();
        const storedUrl = String(data.imageUrl || '');
        const resolvedTerm: FoodTerm =
          data.foodTerm === FoodTerm.LONG_TERM ? FoodTerm.LONG_TERM : FoodTerm.SHORT_TERM;
        const rawPreparedTime = String(data.preparedTime || '');
        const preparedTime: PreparedTimeSlot | '' =
          rawPreparedTime === PreparedTimeSlot.MORNING ||
          rawPreparedTime === PreparedTimeSlot.AFTERNOON ||
          rawPreparedTime === PreparedTimeSlot.EVENING
            ? (rawPreparedTime as PreparedTimeSlot)
            : '';
        const actionMode: FoodActionMode =
          data.actionMode === FoodActionMode.TRACK ? FoodActionMode.TRACK : FoodActionMode.REMIND;

        return {
          id: d.id,
          userId: String(data.userId || uid),
          foodName: String(data.foodName || ''),
          category: (data.category as FoodCategory) || FoodCategory.OTHER,
          foodTerm: resolvedTerm,
          actionMode,
          preparedTime,
          preparedDate: String(data.preparedDate || ''),
          expiresAtMs:
            typeof data.expiresAtMs === 'number' && data.expiresAtMs > 0
              ? data.expiresAtMs
              : undefined,
          quantity: Number(data.quantity) || 0,
          unit: (data.unit as WasteUnit) || WasteUnit.KG,
          date: String(data.date || getTodayDateString()),
          mfgDate: String(data.mfgDate || ''),
          expiryDate: String(data.expiryDate || ''),
          location: String(data.location || ''),
          reason: (data.reason as WasteReason) || WasteReason.OTHER,
          description: String(data.description || ''),
          imageUrl: storedUrl || getCachedLocalPhoto(uid, d.id),
          status: (data.status as WasteStatus) || WasteStatus.REPORTED,
          donationId: data.donationId ? String(data.donationId) : undefined,
          donationDestination: data.donationDestination ? String(data.donationDestination) : undefined,
          createdAt: timestampToMs(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToNotifications(
  uid: string,
  onUpdate: (notifications: AppNotification[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/notifications`;
  const q = query(collection(db, 'users', uid, 'notifications'), where('userId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: AppNotification[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          type: (data.type as NotificationType) || NotificationType.REPORT_SUBMITTED,
          title: String(data.title || ''),
          message: String(data.message || ''),
          read: Boolean(data.read),
          createdAt: timestampToMs(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createFoodWasteReport(
  uid: string,
  input: SubmitFoodReportPayload
): Promise<string> {
  const reportId = `rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const reportPath = `users/${uid}/reports/${reportId}`;

  const safeFoodName = clampString(input.foodName, 120);
  const safeDate = VALID_DATE_REGEX.test(input.date) ? input.date : getTodayDateString();
  const safeFoodTerm: FoodTerm =
    input.foodTerm === FoodTerm.LONG_TERM ? FoodTerm.LONG_TERM : FoodTerm.SHORT_TERM;
  const safeActionMode: FoodActionMode =
    input.actionMode === FoodActionMode.TRACK ? FoodActionMode.TRACK : FoodActionMode.REMIND;

  // Strictly separate short-term vs long-term persisted fields
  const isShortTerm = safeFoodTerm === FoodTerm.SHORT_TERM;
  const safePreparedTime: PreparedTimeSlot | '' = isShortTerm
    ? input.preparedTime || PreparedTimeSlot.MORNING
    : '';
  const safePreparedDate =
    isShortTerm && input.preparedDate && VALID_DATE_REGEX.test(input.preparedDate)
      ? input.preparedDate
      : isShortTerm
        ? safeDate
        : '';
  const safeExpiresAtMs = isShortTerm
    ? input.expiresAtMs ||
      computeShortTermExpiresAtMs(safePreparedDate, safePreparedTime, input.category)
    : 0;

  const safeQuantity = isShortTerm
    ? 0
    : Math.min(Math.max(Number(input.quantity) || 0.1, 0.01), 100000);
  const safeUnit = isShortTerm ? WasteUnit.PORTIONS : input.unit || WasteUnit.KG;
  const safeMfgDate =
    !isShortTerm && input.mfgDate && VALID_DATE_REGEX.test(input.mfgDate) ? input.mfgDate : '';
  const safeExpiryDate =
    !isShortTerm && input.expiryDate && VALID_DATE_REGEX.test(input.expiryDate)
      ? input.expiryDate
      : '';
  const safeLocation = clampString(input.location || '', 120);
  const safeDescription = clampString(input.description || '', 1000);

  // Photo is already compressed and uploaded asynchronously in the background by ReportScreen
  const persistedImageUrl = sanitizeImageValue(input.imageUrl || '');
  if (persistedImageUrl && persistedImageUrl.startsWith('data:image/')) {
    cacheLocalPhoto(uid, reportId, persistedImageUrl);
  }

  const freshness = getFoodFreshness({
    foodTerm: safeFoodTerm,
    category: input.category,
    preparedDate: safePreparedDate,
    preparedTime: safePreparedTime,
    expiresAtMs: safeExpiresAtMs || undefined,
    expiryDate: safeExpiryDate,
    date: safeDate,
  });

  const effectiveStatus =
    freshness?.status === FreshnessStatus.EXPIRED ? WasteStatus.WASTED : WasteStatus.REPORTED;

  const itemSummary = describeFoodItemForNotification({
    foodName: safeFoodName,
    foodTerm: safeFoodTerm,
    quantity: safeQuantity,
    unit: safeUnit,
    preparedTime: safePreparedTime,
    preparedDate: safePreparedDate,
  });

  // Always emit a clear food-added confirmation notification, plus immediate urgency reminder if needed
  const addedNotifId = `added_${reportId}`;
  const addedTitle = `Food added: ${safeFoodName}`;
  const addedMessage =
    effectiveStatus === WasteStatus.WASTED
      ? `${itemSummary} was logged as ${getFoodTermLabel(safeFoodTerm)} food, but it is already expired (${freshness?.label}) and was placed in Expired Food.`
      : safeActionMode === FoodActionMode.REMIND
        ? `${itemSummary} (${getFoodTermLabel(safeFoodTerm)}) added with expiry reminders active — ${freshness?.label || 'freshness tracked'}.`
        : `${itemSummary} (${getFoodTermLabel(safeFoodTerm)}) added to your food tracking list — ${freshness?.label || 'freshness tracked'}.`;

  try {
    const batch = writeBatch(db);
    const reportDoc: Record<string, unknown> = {
      userId: uid,
      foodName: safeFoodName,
      category: input.category,
      foodTerm: safeFoodTerm,
      actionMode: safeActionMode,
      preparedTime: safePreparedTime,
      preparedDate: safePreparedDate,
      expiresAtMs: safeExpiresAtMs,
      quantity: safeQuantity,
      unit: safeUnit,
      date: safeDate,
      mfgDate: safeMfgDate,
      expiryDate: safeExpiryDate,
      location: safeLocation,
      reason: WasteReason.OTHER,
      description: safeDescription,
      imageUrl: persistedImageUrl,
      status: effectiveStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'users', uid, 'reports', reportId), reportDoc);

    batch.set(doc(db, 'users', uid, 'notifications', addedNotifId), {
      userId: uid,
      type:
        freshness?.status === FreshnessStatus.EXPIRED ||
        freshness?.status === FreshnessStatus.EXPIRING_SOON
          ? NotificationType.EXPIRY_REMINDER
          : NotificationType.REPORT_SUBMITTED,
      title: clampString(addedTitle, 140),
      message: clampString(addedMessage, 500),
      read: false,
      createdAt: serverTimestamp(),
    });

    if (freshness && freshness.status === FreshnessStatus.EXPIRING_SOON) {
      const soonNotifId = `exp_${reportId}_${freshness.state}`;
      triggeredExpiryNotifKeys.add(`${uid}:${soonNotifId}`);
      batch.set(doc(db, 'users', uid, 'notifications', soonNotifId), {
        userId: uid,
        type: NotificationType.EXPIRY_REMINDER,
        title: clampString(`Expiring soon: ${safeFoodName}`, 140),
        message: clampString(
          `${itemSummary} — ${freshness.label}. Use it soon or select it in the Donation section before expiry.`,
          500
        ),
        read: false,
        createdAt: serverTimestamp(),
      });
    } else if (freshness && freshness.status === FreshnessStatus.EXPIRED) {
      triggeredExpiryNotifKeys.add(`${uid}:exp_${reportId}_expired`);
    }

    await batch.commit();
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reportPath);
  }
}

export async function publishDonationFromReport(
  uid: string,
  provider: User,
  report: FoodWasteReport,
  details: DonationRequestDetails
): Promise<string> {
  const freshness = getFoodFreshness(report);
  if (freshness && !freshness.isSafeToDonate) {
    throw new Error('Expired or unsafe food cannot be donated.');
  }

  const safePickup = clampString(details.pickupLocation || '', 120);
  if (!safePickup) {
    throw new Error('Pickup Address is required.');
  }

  const phoneCheck = validateContactPhone(details.contactPhone || '');
  if (!phoneCheck.valid) {
    throw new Error(phoneCheck.error || 'Please enter a valid contact number.');
  }
  const safePhone = clampString(details.contactPhone, 32);

  const donationId = `don-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const donationPath = `donations/${donationId}`;
  const notifId = `donpub_${donationId}`;

  const safeNotes = clampString(details.notes || '', 500);
  const safeFoodTerm: FoodTerm =
    report.foodTerm === FoodTerm.LONG_TERM ? FoodTerm.LONG_TERM : FoodTerm.SHORT_TERM;
  const isShortTerm = safeFoodTerm === FoodTerm.SHORT_TERM;
  const safeImageUrl = sanitizeImageValue(report.imageUrl || '');

  const itemSummary = describeFoodItemForNotification({
    foodName: report.foodName,
    foodTerm: safeFoodTerm,
    quantity: report.quantity,
    unit: report.unit,
    preparedTime: report.preparedTime,
    preparedDate: report.preparedDate,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'donations', donationId), {
      providerId: uid,
      providerName: clampString(provider.organizationName || provider.name || 'Food Provider', 120),
      contactPhone: safePhone,
      reportId: report.id,
      foodName: clampString(report.foodName, 120),
      category: report.category,
      foodTerm: safeFoodTerm,
      preparedTime: isShortTerm ? report.preparedTime || '' : '',
      preparedDate:
        isShortTerm && report.preparedDate && VALID_DATE_REGEX.test(report.preparedDate)
          ? report.preparedDate
          : '',
      expiresAtMs: isShortTerm ? report.expiresAtMs || 0 : 0,
      quantity: isShortTerm ? 0 : Math.min(Math.max(Number(report.quantity) || 0.1, 0.01), 100000),
      unit: isShortTerm ? WasteUnit.PORTIONS : report.unit,
      mfgDate: !isShortTerm && report.mfgDate && VALID_DATE_REGEX.test(report.mfgDate) ? report.mfgDate : '',
      expiryDate:
        !isShortTerm && report.expiryDate && VALID_DATE_REGEX.test(report.expiryDate)
          ? report.expiryDate
          : '',
      pickupLocation: safePickup,
      notes: safeNotes,
      imageUrl: safeImageUrl,
      status: DonationOfferStatus.AVAILABLE,
      ashramId: '',
      ashramName: '',
      acceptorContactName: '',
      acceptorPhone: '',
      acceptorLocation: '',
      acceptorNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Link donation directly to original food record without duplicating it
    batch.update(doc(db, 'users', uid, 'reports', report.id), {
      donationId,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'notifications', notifId), {
      userId: uid,
      type: NotificationType.DONATION_RECORDED,
      title: clampString(`Donation submitted: ${report.foodName}`, 140),
      message: clampString(
        `${itemSummary} is listed for donation. Pickup Address: ${safePickup} · Contact: ${safePhone}.`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return donationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, donationPath);
  }
}

export async function markDonationCompletedByProviderInCloud(
  providerUid: string,
  donation: DonationOffer
): Promise<void> {
  // Provider can mark as Picked Up only after an acceptor has accepted/claimed the donation
  if (
    donation.providerId !== providerUid ||
    donation.status !== DonationOfferStatus.CLAIMED
  ) {
    return;
  }
  const donationPath = `donations/${donation.id}`;
  const ts = Date.now();
  const notifId = `doncomp_${donation.id}_${ts}_p`;
  const acceptorLabel = donation.ashramName || donation.acceptorContactName || 'Acceptor';

  // Step 1: Mark the donation as Picked Up first
  try {
    await updateDoc(doc(db, 'donations', donation.id), {
      status: DonationOfferStatus.PICKED_UP,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, donationPath);
  }

  // Step 2: Update the linked food report status (non-blocking if report was already completed/removed)
  if (donation.reportId && VALID_ID_REGEX.test(donation.reportId)) {
    try {
      await updateDoc(doc(db, 'users', providerUid, 'reports', donation.reportId), {
        status: WasteStatus.DONATED,
        donationId: donation.id,
        updatedAt: serverTimestamp(),
      });
    } catch (reportErr) {
      console.warn('Could not sync linked report status to Donated:', reportErr);
    }
  }

  // Step 3: Notify provider and claiming acceptor (non-blocking)
  try {
    await setDoc(doc(db, 'users', providerUid, 'notifications', notifId), {
      userId: providerUid,
      type: NotificationType.IMPACT_MILESTONE,
      title: clampString(`Marked picked up: ${donation.foodName}`, 140),
      message: clampString(
        `${donation.foodName} was handed over and marked Picked Up by ${acceptorLabel}${donation.acceptorPhone ? ` (${donation.acceptorPhone})` : ''}.`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (notifErr) {
    console.warn('Could not save pickup confirmation notification for provider:', notifErr);
  }

  if (donation.ashramId && VALID_ID_REGEX.test(donation.ashramId)) {
    try {
      await setDoc(
        doc(db, 'users', donation.ashramId, 'notifications', `doncomp_${donation.id}_${ts}_a`),
        {
          userId: donation.ashramId,
          senderId: providerUid,
          donationId: donation.id,
          type: NotificationType.IMPACT_MILESTONE,
          title: clampString(`Pickup confirmed: ${donation.foodName}`, 140),
          message: clampString(
            `${donation.providerName} marked ${donation.foodName} as Picked Up. Thank you for collecting the donation!`,
            500
          ),
          read: false,
          createdAt: serverTimestamp(),
        }
      );
    } catch (notifErr) {
      console.warn('Could not deliver pickup confirmation notification to acceptor:', notifErr);
    }
  }
}

export async function claimDonationInCloud(
  ashramUser: User,
  donation: DonationOffer,
  details?: AcceptorClaimDetails
): Promise<void> {
  if (donation.status !== DonationOfferStatus.AVAILABLE) {
    throw new Error('This donation is no longer available.');
  }
  if (donation.providerId === ashramUser.id) {
    throw new Error('You cannot accept a donation posted by your own account.');
  }

  const donationPath = `donations/${donation.id}`;
  const acceptorDisplayName = clampString(
    details?.acceptorName || ashramUser.organizationName || ashramUser.name || 'Acceptor',
    120
  );
  const acceptorContactName = clampString(
    details?.contactPerson || ashramUser.name || acceptorDisplayName,
    120
  );
  const rawPhone = details?.phone ?? ashramUser.phone ?? '';
  const phoneCheck = validateContactPhone(rawPhone);
  if (!phoneCheck.valid) {
    throw new Error(phoneCheck.error || 'Please provide a valid contact number.');
  }
  const acceptorPhone = clampString(rawPhone, 32);
  const acceptorLocation = clampString(details?.location || ashramUser.location || '', 160);
  if (!acceptorLocation) {
    throw new Error('Please provide your address or location.');
  }
  const acceptorNotes = clampString(details?.notes || '', 300);

  const ts = Date.now();
  const providerNotifId = `donclaim_${donation.id}_${ts}_p`;
  const ashramNotifId = `donclaim_${donation.id}_${ts}_a`;
  const itemSummary = describeFoodItemForNotification(donation);

  // Step 1: Commit the donation acceptance & acceptor details first
  try {
    await updateDoc(doc(db, 'donations', donation.id), {
      status: DonationOfferStatus.CLAIMED,
      ashramId: ashramUser.id,
      ashramName: acceptorDisplayName,
      acceptorContactName,
      acceptorPhone,
      acceptorLocation,
      acceptorNotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, donationPath);
  }

  // Step 2: Deliver real-time notifications to both provider and acceptor (non-blocking)
  try {
    await setDoc(doc(db, 'users', donation.providerId, 'notifications', providerNotifId), {
      userId: donation.providerId,
      senderId: ashramUser.id,
      donationId: donation.id,
      type: NotificationType.DONATION_RECORDED,
      title: clampString(`Donation accepted by ${acceptorDisplayName}`, 140),
      message: clampString(
        `${acceptorDisplayName}${acceptorContactName && acceptorContactName !== acceptorDisplayName ? ` (${acceptorContactName})` : ''} accepted ${itemSummary}. Contact: ${acceptorPhone} · Location: ${acceptorLocation}. You can mark it Picked Up once handed over.`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (notifErr) {
    console.warn('Could not deliver acceptance notification to provider:', notifErr);
  }

  try {
    await setDoc(doc(db, 'users', ashramUser.id, 'notifications', ashramNotifId), {
      userId: ashramUser.id,
      type: NotificationType.DONATION_RECORDED,
      title: clampString(`Pickup accepted: ${donation.foodName}`, 140),
      message: clampString(
        `You accepted ${itemSummary} from ${donation.providerName}. Pickup Address: ${donation.pickupLocation}${donation.contactPhone ? ` · Contact: ${donation.contactPhone}` : ''}.`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (notifErr) {
    console.warn('Could not save local pickup notification for acceptor:', notifErr);
  }
}

export async function markDonationPickedUpInCloud(
  ashramUser: User,
  donation: DonationOffer
): Promise<void> {
  if (donation.status !== DonationOfferStatus.CLAIMED || donation.ashramId !== ashramUser.id) return;
  const donationPath = `donations/${donation.id}`;
  const ashramDisplayName = clampString(
    donation.ashramName || ashramUser.organizationName || ashramUser.name || 'Acceptor',
    120
  );
  const ts = Date.now();
  const providerNotifId = `donpick_${donation.id}_${ts}_p`;
  const ashramNotifId = `donpick_${donation.id}_${ts}_a`;
  const itemSummary = describeFoodItemForNotification(donation);

  try {
    await updateDoc(doc(db, 'donations', donation.id), {
      status: DonationOfferStatus.PICKED_UP,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, donationPath);
  }

  try {
    await setDoc(doc(db, 'users', donation.providerId, 'notifications', providerNotifId), {
      userId: donation.providerId,
      senderId: ashramUser.id,
      donationId: donation.id,
      type: NotificationType.IMPACT_MILESTONE,
      title: clampString(`Donation picked up: ${donation.foodName}`, 140),
      message: clampString(
        `${ashramDisplayName} confirmed pickup of ${itemSummary}. Thank you for preventing food waste!`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (notifErr) {
    console.warn('Could not deliver pickup notification to provider:', notifErr);
  }

  try {
    await setDoc(doc(db, 'users', ashramUser.id, 'notifications', ashramNotifId), {
      userId: ashramUser.id,
      type: NotificationType.IMPACT_MILESTONE,
      title: clampString(`Pickup completed: ${donation.foodName}`, 140),
      message: clampString(
        `${itemSummary} from ${donation.providerName} has been marked Picked Up.`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (notifErr) {
    console.warn('Could not save pickup completion notification for acceptor:', notifErr);
  }
}

export async function releaseDonationClaimInCloud(
  ashramUser: User,
  donation: DonationOffer
): Promise<void> {
  if (donation.status !== DonationOfferStatus.CLAIMED || donation.ashramId !== ashramUser.id) return;
  const donationPath = `donations/${donation.id}`;
  const ashramNotifId = `donrel_${donation.id}_${Date.now()}`;
  const itemSummary = describeFoodItemForNotification(donation);

  try {
    await updateDoc(doc(db, 'donations', donation.id), {
      status: DonationOfferStatus.AVAILABLE,
      ashramId: '',
      ashramName: '',
      acceptorContactName: '',
      acceptorPhone: '',
      acceptorLocation: '',
      acceptorNotes: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, donationPath);
  }

  try {
    await setDoc(doc(db, 'users', ashramUser.id, 'notifications', ashramNotifId), {
      userId: ashramUser.id,
      type: NotificationType.REMINDER,
      title: clampString(`Pickup released: ${donation.foodName}`, 140),
      message: clampString(
        `${itemSummary} was returned to the Available pool.`,
        500
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (notifErr) {
    console.warn('Could not save pickup release notification:', notifErr);
  }
}

export async function cancelDonationInCloud(
  providerUid: string,
  donation: DonationOffer
): Promise<void> {
  if (donation.status !== DonationOfferStatus.AVAILABLE || donation.providerId !== providerUid) return;
  const donationPath = `donations/${donation.id}`;

  try {
    await updateDoc(doc(db, 'donations', donation.id), {
      status: DonationOfferStatus.CANCELLED,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, donationPath);
  }

  if (donation.reportId && VALID_ID_REGEX.test(donation.reportId)) {
    try {
      await updateDoc(doc(db, 'users', providerUid, 'reports', donation.reportId), {
        status: WasteStatus.REPORTED,
        donationId: '',
        updatedAt: serverTimestamp(),
      });
    } catch (reportErr) {
      console.warn('Could not clear donationId on original report:', reportErr);
    }
  }
}

export async function updateReportStatusInCloud(
  uid: string,
  report: FoodWasteReport,
  newStatus: WasteStatus
): Promise<void> {
  if (report.status === WasteStatus.COMPLETED || report.status === newStatus) {
    return;
  }
  const reportPath = `users/${uid}/reports/${report.id}`;
  const notifId = `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const isDonation = newStatus === WasteStatus.DONATED;
  const isConsumed = newStatus === WasteStatus.CONSUMED;
  const isWasted = newStatus === WasteStatus.WASTED;
  const isSaved = isConsumed || newStatus === WasteStatus.COMPLETED || newStatus === WasteStatus.RECYCLED;
  const itemSummary = describeFoodItemForNotification(report);

  const title = clampString(
    isConsumed
      ? `Food consumed before expiry: ${report.foodName}`
      : isWasted
        ? `Moved to Expired / Waste: ${report.foodName}`
        : isDonation
          ? 'Your food donation was recorded'
          : isSaved
            ? 'You have helped reduce food waste'
            : `Report marked as ${newStatus}`,
    140
  );
  const message = clampString(
    isConsumed
      ? `${itemSummary} was marked Consumed and added to Food Saved.`
      : isWasted
        ? `${itemSummary} was moved to Expired / Food Waste.`
        : `${itemSummary} status updated to ${newStatus}.`,
    500
  );

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'reports', report.id), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'notifications', notifId), {
      userId: uid,
      type: isWasted
        ? NotificationType.EXPIRY_REMINDER
        : isDonation
          ? NotificationType.DONATION_RECORDED
          : isSaved
            ? NotificationType.IMPACT_MILESTONE
            : NotificationType.REPORT_SUBMITTED,
      title,
      message,
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, reportPath);
  }
}

export async function deleteReportInCloud(uid: string, reportId: string): Promise<void> {
  const path = `users/${uid}/reports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reports', reportId));
    removeCachedLocalPhoto(uid, reportId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markNotificationReadInCloud(uid: string, notifId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncExpiryNotificationsInCloud(
  uid: string,
  reports: FoodWasteReport[],
  existingNotifications: AppNotification[],
  providerDonations: DonationOffer[] = []
): Promise<Array<{ title: string; message: string }>> {
  const existingIds = new Set(existingNotifications.map((n) => n.id));
  const completedDonationReportIds = new Set(
    providerDonations
      .filter((d) => d.status === DonationOfferStatus.PICKED_UP)
      .map((d) => d.reportId)
  );
  const pendingNotifs: Array<{ id: string; title: string; message: string }> = [];
  const reportsToMarkWasted: string[] = [];
  const reportsToMarkDonated: string[] = [];

  for (const report of reports) {
    if (!VALID_ID_REGEX.test(report.id)) continue;

    // Sync report status to DONATED if an Ashram completed pickup
    if (
      completedDonationReportIds.has(report.id) &&
      report.status !== WasteStatus.DONATED &&
      report.status !== WasteStatus.COMPLETED
    ) {
      reportsToMarkDonated.push(report.id);
      continue;
    }

    if (
      report.status === WasteStatus.COMPLETED ||
      report.status === WasteStatus.DONATED ||
      report.status === WasteStatus.RECYCLED ||
      report.status === WasteStatus.CONSUMED
    ) {
      continue;
    }

    const freshness = getFoodFreshness(report);
    if (!freshness || freshness.status === FreshnessStatus.FRESH) {
      continue;
    }

    if (freshness.status === FreshnessStatus.EXPIRED && report.status !== WasteStatus.WASTED) {
      reportsToMarkWasted.push(report.id);
    }

    const notifId = `exp_${report.id}_${freshness.state}`;
    const sessionKey = `${uid}:${notifId}`;
    if (existingIds.has(notifId) || triggeredExpiryNotifKeys.has(sessionKey)) {
      continue;
    }

    triggeredExpiryNotifKeys.add(sessionKey);
    const itemSummary = describeFoodItemForNotification(report);
    const title = clampString(
      freshness.status === FreshnessStatus.EXPIRED
        ? `Expired food: ${report.foodName}`
        : `Expiring soon: ${report.foodName}`,
      140
    );
    const message = clampString(
      freshness.status === FreshnessStatus.EXPIRED
        ? `${itemSummary} is now expired (${freshness.label}) and has been moved to the Expired Food section.`
        : `${itemSummary} — ${freshness.label}. Use it soon or donate it from the Donation section before expiry.`,
      500
    );
    pendingNotifs.push({ id: notifId, title, message });
  }

  if (
    pendingNotifs.length === 0 &&
    reportsToMarkWasted.length === 0 &&
    reportsToMarkDonated.length === 0
  ) {
    return [];
  }

  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    for (const reportId of reportsToMarkDonated) {
      batch.update(doc(db, 'users', uid, 'reports', reportId), {
        status: WasteStatus.DONATED,
        updatedAt: serverTimestamp(),
      });
    }
    for (const reportId of reportsToMarkWasted) {
      batch.update(doc(db, 'users', uid, 'reports', reportId), {
        status: WasteStatus.WASTED,
        updatedAt: serverTimestamp(),
      });
    }
    for (const item of pendingNotifs) {
      batch.set(doc(db, 'users', uid, 'notifications', item.id), {
        userId: uid,
        type: NotificationType.EXPIRY_REMINDER,
        title: item.title,
        message: item.message,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return pendingNotifs.map(({ title, message }) => ({ title, message }));
  } catch (error) {
    for (const item of pendingNotifs) {
      triggeredExpiryNotifKeys.delete(`${uid}:${item.id}`);
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsReadInCloud(
  uid: string,
  notifications: AppNotification[]
): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;

  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    for (const item of unread) {
      batch.update(doc(db, 'users', uid, 'notifications', item.id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileInCloud(
  uid: string,
  updates: Partial<
    Pick<User, 'name' | 'email' | 'location' | 'organizationName' | 'phone' | 'avatarUrl'>
  >
): Promise<void> {
  const path = `users/${uid}`;
  let safeAvatar = updates.avatarUrl;
  if (safeAvatar !== undefined) {
    safeAvatar = await uploadOrPersistImage(`users/${uid}/avatar_${Date.now()}.jpg`, safeAvatar);
  }

  const userPayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.name !== undefined) userPayload.name = clampString(updates.name, 120);
  if (updates.email !== undefined) userPayload.email = clampString(updates.email, 254);
  if (updates.location !== undefined) userPayload.location = clampString(updates.location, 120);
  if (updates.organizationName !== undefined) {
    userPayload.organizationName = clampString(updates.organizationName, 120);
  }
  if (updates.phone !== undefined) userPayload.phone = clampString(updates.phone, 32);
  if (safeAvatar !== undefined) userPayload.avatarUrl = safeAvatar;

  try {
    await updateDoc(doc(db, 'users', uid), userPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserSettingsInCloud(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayUnit: settings.displayUnit,
      theme: settings.theme,
      dailyReminder: settings.dailyReminder,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearUserCloudDatabase(
  uid: string,
  reports: FoodWasteReport[],
  notifications: AppNotification[]
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    for (const r of reports) {
      batch.delete(doc(db, 'users', uid, 'reports', r.id));
      removeCachedLocalPhoto(uid, r.id);
    }
    for (const n of notifications) {
      batch.delete(doc(db, 'users', uid, 'notifications', n.id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
