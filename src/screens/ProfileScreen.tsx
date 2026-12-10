import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  ChevronRight,
  Download,
  HelpCircle,
  Info,
  LogOut,
  MapPin,
  Moon,
  Phone,
  Settings,
  Sun,
  Trash2,
  UserPen,
  X,
} from 'lucide-react';
import {
  AppSettings,
  DashboardStats,
  DonationOffer,
  DonationOfferStatus,
  FoodWasteReport,
  User,
} from '../model/types';
import {
  compressImageFile,
  convertToKg,
  exportReportsAsCsv,
  formatWeight,
} from '../data/repository';

interface ProfileScreenProps {
  user: User;
  stats: DashboardStats;
  reports: FoodWasteReport[];
  ashramDonations?: DonationOffer[];
  settings: AppSettings;
  initialOpenSettings?: boolean;
  onSettingsOpenChange?: (open: boolean) => void;
  onUpdateProfile: (
    updates: Partial<
      Pick<User, 'name' | 'email' | 'location' | 'organizationName' | 'phone' | 'avatarUrl'>
    >
  ) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onResetDatabase: () => void;
  onLogout: () => void;
}

type ActiveModal = null | 'edit' | 'settings' | 'help' | 'about';

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  stats,
  reports,
  ashramDonations = [],
  settings,
  initialOpenSettings = false,
  onSettingsOpenChange,
  onUpdateProfile,
  onUpdateSettings,
  onResetDatabase,
  onLogout,
}) => {
  const isAshram = user.role === 'ashram';
  const [activeModal, setActiveModal] = useState<ActiveModal>(
    initialOpenSettings ? 'settings' : null
  );
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    if (initialOpenSettings) {
      setActiveModal('settings');
    }
  }, [initialOpenSettings]);

  const closeModal = () => {
    const wasSettings = activeModal === 'settings';
    setActiveModal(null);
    setConfirmingReset(false);
    if (wasSettings) {
      onSettingsOpenChange?.(false);
    }
  };

  // Edit Profile Form State
  const [editName, setEditName] = useState(user.name);
  const [editOrgName, setEditOrgName] = useState(user.organizationName);
  const [editPhone, setEditPhone] = useState(user.phone);
  const [editEmail, setEditEmail] = useState(user.email);
  const [editLocation, setEditLocation] = useState(user.location);
  const [editAvatar, setEditAvatar] = useState(user.avatarUrl);
  const [editError, setEditError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const ashramMetrics = useMemo(() => {
    const claimed = ashramDonations.filter((d) => d.status === DonationOfferStatus.CLAIMED).length;
    const picked = ashramDonations.filter((d) => d.status === DonationOfferStatus.PICKED_UP);
    const receivedKg = picked.reduce((sum, d) => sum + convertToKg(d.quantity, d.unit), 0);
    return {
      totalPickups: ashramDonations.length,
      activeClaims: claimed,
      receivedKg,
    };
  }, [ashramDonations]);

  const openEditModal = () => {
    setEditName(user.name);
    setEditOrgName(user.organizationName);
    setEditPhone(user.phone);
    setEditEmail(user.email);
    setEditLocation(user.location);
    setEditAvatar(user.avatarUrl);
    setEditError('');
    setActiveModal('edit');
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 360);
      setEditAvatar(compressed);
      setAvatarFailed(false);
    } catch {
      setEditError('Could not process that profile picture.');
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (editName.trim().length < 2) {
      setEditError('Name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())) {
      setEditError('Please enter a valid email address.');
      return;
    }
    onUpdateProfile({
      name: editName.trim(),
      organizationName: editOrgName.trim(),
      phone: editPhone.trim(),
      email: editEmail.trim(),
      location: editLocation.trim() || (isAshram ? 'Ashram Main Gate' : 'Main Kitchen'),
      avatarUrl: editAvatar,
    });
    setActiveModal(null);
  };

  const displayName = isAshram && user.organizationName ? user.organizationName : user.name;
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-5">
      <header className="pt-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Profile
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
          {isAshram
            ? 'Manage your Ashram profile, contact details, and food rescue impact.'
            : 'Manage your account, preferences, and waste reduction impact.'}
        </p>
      </header>

      {/* Profile Header Card */}
      <section className="bg-white dark:bg-zinc-900 rounded-3xl p-5 sm:p-6 border border-zinc-200/80 dark:border-zinc-800">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-emerald-50 dark:bg-emerald-950/60 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center shrink-0">
            {user.avatarUrl && !avatarFailed ? (
              <img
                src={user.avatarUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display font-bold text-xl text-emerald-800 dark:text-emerald-300">
                {initials}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-0.5">
              {isAshram ? 'Ashram / Shelter Account' : 'Food Provider Account'}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 truncate">
              {displayName}
            </h2>
            {isAshram && user.organizationName && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Coordinator: {user.name}
              </p>
            )}
            <p className="text-sm text-zinc-600 dark:text-zinc-400 truncate">{user.email}</p>
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{user.location}</span>
              </span>
              {user.phone && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>{user.phone}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 3 Impact Metrics */}
        {isAshram ? (
          <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-zinc-100 dark:border-zinc-800 text-center">
            <div>
              <div className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                {ashramMetrics.totalPickups}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Total Pickups</div>
            </div>
            <div>
              <div className="font-display text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatWeight(ashramMetrics.receivedKg, settings.displayUnit)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Food Received</div>
            </div>
            <div>
              <div className="font-display text-lg sm:text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                {ashramMetrics.activeClaims}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Active Claims</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-zinc-100 dark:border-zinc-800 text-center">
            <div>
              <div className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                {stats.totalReports}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Total Entries</div>
            </div>
            <div>
              <div className="font-display text-lg sm:text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatWeight(stats.totalSavedKg, settings.displayUnit)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Food Saved</div>
            </div>
            <div>
              <div className="font-display text-lg sm:text-xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                {formatWeight(stats.totalDonatedKg, settings.displayUnit)}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">Donated</div>
            </div>
          </div>
        )}
      </section>

      {/* Menu List */}
      <section className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800">
        <button
          type="button"
          onClick={openEditModal}
          className="w-full min-h-[58px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors text-left"
        >
          <span className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <UserPen className="w-[18px] h-[18px]" />
            </span>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Edit Profile
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-zinc-400" />
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModal('settings');
            onSettingsOpenChange?.(true);
          }}
          className="w-full min-h-[58px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors text-left"
        >
          <span className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center">
              <Settings className="w-[18px] h-[18px]" />
            </span>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Settings
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-zinc-400" />
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('help')}
          className="w-full min-h-[58px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors text-left"
        >
          <span className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center">
              <HelpCircle className="w-[18px] h-[18px]" />
            </span>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Help</span>
          </span>
          <ChevronRight className="w-4 h-4 text-zinc-400" />
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('about')}
          className="w-full min-h-[58px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors text-left"
        >
          <span className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
              <Info className="w-[18px] h-[18px]" />
            </span>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">About</span>
          </span>
          <ChevronRight className="w-4 h-4 text-zinc-400" />
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[58px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 transition-colors text-left"
        >
          <span className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <LogOut className="w-[18px] h-[18px]" />
            </span>
            <span className="text-sm font-semibold text-rose-600 dark:text-rose-400">Logout</span>
          </span>
          <ChevronRight className="w-4 h-4 text-rose-400" />
        </button>
      </section>

      {/* Bottom Sheet Modals */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <div
            className="w-full sm:max-w-md max-h-[88vh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-3 pb-1 flex justify-center sm:hidden">
              <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                {activeModal === 'edit' && 'Edit Profile'}
                {activeModal === 'settings' && 'Settings'}
                {activeModal === 'help' && 'Help & Guide'}
                {activeModal === 'about' && 'About'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 pb-8">
              {/* EDIT PROFILE */}
              {activeModal === 'edit' && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  {editError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
                      {editError}
                    </div>
                  )}

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center border border-zinc-200 dark:border-zinc-700 shrink-0">
                      {editAvatar ? (
                        <img
                          src={editAvatar}
                          alt="Profile preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-display font-bold text-emerald-700 dark:text-emerald-300">
                          {initials}
                        </span>
                      )}
                    </div>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" />
                      Change Photo
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      {isAshram ? 'Ashram / Shelter Name' : 'Organization / Kitchen Name (Optional)'}
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={120}
                        value={editOrgName}
                        onChange={(e) => setEditOrgName(e.target.value)}
                        placeholder={isAshram ? 'Shanti Niketan Ashram' : 'e.g., Green Leaf Kitchen'}
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      {isAshram ? 'Coordinator Name' : 'Full Name'}
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Contact Phone
                    </label>
                    <input
                      type="tel"
                      maxLength={32}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      maxLength={254}
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      {isAshram ? 'Ashram Address' : 'Default Kitchen / Location'}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                  >
                    Save Changes
                  </button>
                </form>
              )}

              {/* SETTINGS */}
              {activeModal === 'settings' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Appearance
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Switch between light and dark theme
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          theme: settings.theme === 'dark' ? 'light' : 'dark',
                        })
                      }
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {settings.theme === 'dark' ? (
                        <>
                          <Sun className="w-4 h-4" />
                          Light
                        </>
                      ) : (
                        <>
                          <Moon className="w-4 h-4" />
                          Dark
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Dashboard Weight Unit
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Unit shown on summary metrics
                      </div>
                    </div>
                    <div className="flex items-center p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800">
                      {(['kg', 'lbs'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => onUpdateSettings({ ...settings, displayUnit: u })}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                            settings.displayUnit === u
                              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {isAshram ? 'Donation Alerts' : 'Daily Expiry Reminder'}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {isAshram
                          ? 'Notify when new donations are posted'
                          : 'Remind before food expires'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.dailyReminder}
                      onClick={() =>
                        onUpdateSettings({ ...settings, dailyReminder: !settings.dailyReminder })
                      }
                      className={`w-12 h-7 rounded-full p-1 transition-colors ${
                        settings.dailyReminder
                          ? 'bg-emerald-600'
                          : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          settings.dailyReminder ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {!isAshram && (
                    <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => exportReportsAsCsv(reports)}
                        disabled={reports.length === 0}
                        className="w-full h-11 rounded-xl bg-zinc-100 hover:bg-zinc-200/80 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-sm font-semibold inline-flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Export Reports as CSV ({reports.length})
                      </button>

                      {!confirmingReset ? (
                        <button
                          type="button"
                          onClick={() => setConfirmingReset(true)}
                          className="w-full h-11 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-400 text-sm font-semibold inline-flex items-center justify-center gap-2"
                        >
                          <Trash2 className="w-4 h-4" />
                          Reset Database
                        </button>
                      ) : (
                        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 space-y-2.5">
                          <p className="text-xs text-rose-800 dark:text-rose-300">
                            Delete all of your saved food entries and notifications? This only
                            affects your personal account and cannot be undone.
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmingReset(false)}
                              className="flex-1 h-10 rounded-xl bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-xs font-semibold border border-zinc-200 dark:border-zinc-700"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onResetDatabase();
                                closeModal();
                              }}
                              className="flex-1 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                            >
                              Confirm Reset
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* HELP */}
              {activeModal === 'help' && (
                <div className="space-y-4 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {isAshram ? (
                    <>
                      <div>
                        <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-50 mb-1">
                          1. Browsing Available Food
                        </h4>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                          Filter live donations by Short-Term meals or Long-Term staples, inspect
                          expiry dates and pickup locations, then tap Accept &amp; Claim Pickup.
                        </p>
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-50 mb-1">
                          2. Completing or Releasing Pickups
                        </h4>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                          Open the Pickups tab to call the provider, mark food as Picked Up once
                          collected, or release a claim if plans change.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-50 mb-1">
                          1. Logging Short-Term &amp; Long-Term Food
                        </h4>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                          Tap the + button to log fresh cooked meals (Short-Term) or pantry staples
                          (Long-Term) using live camera capture or gallery upload with MFG &amp;
                          expiry date reminders.
                        </p>
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-50 mb-1">
                          2. Donating Surplus to Ashrams
                        </h4>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                          Choose Donate to Ashram when adding food, or tap Donate on any unexpired
                          item. Nearby Ashrams can claim and pick it up in real time.
                        </p>
                      </div>
                      <div>
                        <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-50 mb-1">
                          3. Consumed vs. Wasted Tracking
                        </h4>
                        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                          Mark items Consumed before expiry to add them to Food Saved. Unconsumed
                          items past expiry move directly to Food Waste.
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ABOUT */}
              {activeModal === 'about' && (
                <div className="space-y-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <p className="font-display font-bold text-base text-zinc-900 dark:text-zinc-50">
                    Food Waste Management System
                  </p>
                  <p>
                    Connects kitchens, households, and food providers with Ashrams and community
                    shelters to prevent spoilage, track expiry dates, and rescue surplus food.
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    Powered by real-time cloud sync so donations, pickups, reminders, and reports
                    stay up to date across every device.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
