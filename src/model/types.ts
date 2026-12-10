export enum FoodCategory {
  // Short-Term categories
  CATERING_FOOD = 'Catering Food',
  COOKED_FOOD = 'Cooked Food',
  HOTEL_FOOD = 'Hotel Food',
  MILK = 'Milk',
  BAKERY = 'Bakery',
  VEGETABLES = 'Vegetables',
  FRUITS = 'Fruits',
  // Long-Term categories
  RICE = 'Rice',
  WHEAT = 'Wheat',
  GRAINS = 'Grains',
  PULSES = 'Pulses',
  PACKAGED_FOOD = 'Packaged Food',
  OIL_SPICES = 'Oil & Spices',
  DAIRY = 'Dairy',
  // Legacy & shared categories (preserved for existing Firestore records)
  BREAD = 'Bread',
  MEAT = 'Meat',
  OTHER = 'Other',
}

export const SHORT_TERM_CATEGORIES: FoodCategory[] = [
  FoodCategory.CATERING_FOOD,
  FoodCategory.COOKED_FOOD,
  FoodCategory.HOTEL_FOOD,
  FoodCategory.MILK,
  FoodCategory.BAKERY,
  FoodCategory.VEGETABLES,
  FoodCategory.FRUITS,
  FoodCategory.OTHER,
];

export const LONG_TERM_CATEGORIES: FoodCategory[] = [
  FoodCategory.RICE,
  FoodCategory.WHEAT,
  FoodCategory.GRAINS,
  FoodCategory.PULSES,
  FoodCategory.PACKAGED_FOOD,
  FoodCategory.OIL_SPICES,
  FoodCategory.DAIRY,
  FoodCategory.OTHER,
];

export enum PreparedTimeSlot {
  MORNING = 'Morning',
  AFTERNOON = 'Afternoon',
  EVENING = 'Evening',
}

export enum FoodActionMode {
  TRACK = 'Track',
  REMIND = 'Remind',
}

export enum FreshnessStatus {
  FRESH = 'Fresh',
  EXPIRING_SOON = 'Expiring Soon',
  EXPIRED = 'Expired',
}

export enum DonationDestinationType {
  ASHRAM = 'Ashram',
  ORPHANAGE = 'Orphanage',
  CHARITABLE_ORG = 'Charitable Organization',
}

export enum DonationTrackingStatus {
  AVAILABLE = 'Available for Donation',
  REQUESTED = 'Donation Requested',
  DONATED = 'Donated',
}

export enum WasteReason {
  EXPIRED = 'Expired',
  EXCESS_FOOD = 'Excess Food',
  SPOILED = 'Spoiled',
  OVERCOOKED = 'Overcooked',
  LEFTOVER = 'Leftover',
  OTHER = 'Other',
}

export enum WasteUnit {
  KG = 'kg',
  G = 'g',
  LITERS = 'liters',
  PACKETS = 'packets',
  LBS = 'lbs',
  BAGS = 'bags',
  PORTIONS = 'portions',
}

export enum WasteStatus {
  REPORTED = 'Reported',
  COLLECTED = 'Collected',
  DONATED = 'Donated',
  RECYCLED = 'Recycled',
  COMPLETED = 'Completed',
  CONSUMED = 'Consumed',
  WASTED = 'Wasted',
}

export type UserRole = 'provider' | 'ashram';

export enum FoodTerm {
  SHORT_TERM = 'short_term',
  LONG_TERM = 'long_term',
}

export enum DonationOfferStatus {
  AVAILABLE = 'Available',
  CLAIMED = 'Claimed',
  PICKED_UP = 'Picked Up',
  CANCELLED = 'Cancelled',
}

export enum NavTab {
  HOME = 'home',
  REPORTS = 'reports',
  ADD = 'add',
  DONATIONS = 'donations',
  NOTIFICATIONS = 'notifications',
  PROFILE = 'profile',
}

export type PublicRoute = 'login' | 'signup' | 'about' | 'contact';
export type ProtectedRoute =
  | 'dashboard'
  | 'records'
  | 'reports'
  | 'history'
  | 'add'
  | 'donations'
  | 'notifications'
  | 'profile'
  | 'settings';
export type AppRoute = PublicRoute | ProtectedRoute;

export enum TimeFilter {
  ALL = 'All',
  TODAY = 'Today',
  THIS_WEEK = 'This Week',
  THIS_MONTH = 'This Month',
}

export enum NotificationType {
  REPORT_SUBMITTED = 'report_submitted',
  DONATION_RECORDED = 'donation_recorded',
  IMPACT_MILESTONE = 'impact_milestone',
  WEEKLY_SUMMARY = 'weekly_summary',
  REMINDER = 'reminder',
  EXPIRY_REMINDER = 'expiry_reminder',
}

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  organizationName: string;
  phone: string;
  location: string;
  avatarUrl: string;
  joinedAt: string;
}

export interface FoodWasteReport {
  id: string;
  userId: string;
  foodName: string;
  category: FoodCategory;
  foodTerm: FoodTerm;
  actionMode?: FoodActionMode;
  // Short-term specific fields
  preparedTime?: PreparedTimeSlot | '';
  preparedDate?: string; // YYYY-MM-DD
  expiresAtMs?: number; // Computed Unix ms expiry timestamp for short-term items
  // Long-term specific fields
  quantity: number;
  unit: WasteUnit;
  date: string; // YYYY-MM-DD
  mfgDate?: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD
  location: string;
  reason: WasteReason;
  description: string;
  imageUrl: string;
  status: WasteStatus;
  donationId?: string;
  donationDestination?: string;
  createdAt: number; // Unix timestamp ms
}

export interface DonationOffer {
  id: string;
  providerId: string;
  providerName: string;
  contactPhone: string;
  reportId: string;
  foodName: string;
  category: FoodCategory;
  foodTerm: FoodTerm;
  // Short-term details
  preparedTime?: PreparedTimeSlot | '';
  preparedDate?: string;
  expiresAtMs?: number;
  // Long-term details
  quantity: number;
  unit: WasteUnit;
  mfgDate: string;
  expiryDate: string;
  // Destination & logistics
  destinationType?: DonationDestinationType;
  destinationName?: string;
  pickupLocation: string;
  notes: string;
  imageUrl: string;
  status: DonationOfferStatus;
  ashramId: string;
  ashramName: string;
  acceptorContactName?: string;
  acceptorPhone?: string;
  acceptorLocation?: string;
  acceptorNotes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: number;
  read: boolean;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  displayUnit: 'kg' | 'lbs';
  dailyReminder: boolean;
  donationAlerts: boolean;
}

export interface DashboardStats {
  totalWasteKg: number;
  totalSavedKg: number;
  totalDonatedKg: number;
  activeTrackedCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  shortTermCount: number;
  longTermCount: number;
  totalReports: number;
}
