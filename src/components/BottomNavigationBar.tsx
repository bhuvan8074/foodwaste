import React from 'react';
import { BarChart3, Bell, HeartHandshake, Home, PackageCheck, Plus, User } from 'lucide-react';
import { NavTab, UserRole } from '../model/types';

interface BottomNavigationBarProps {
  role: UserRole;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadCount: number;
  availableDonationsCount?: number;
}

export const BottomNavigationBar: React.FC<BottomNavigationBarProps> = ({
  role,
  activeTab,
  onSelectTab,
  unreadCount,
  availableDonationsCount = 0,
}) => {
  const navItemClass = (isActive: boolean) =>
    `relative flex flex-col items-center justify-center min-h-[48px] min-w-[44px] rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
      isActive
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
    }`;

  if (role === 'ashram') {
    return (
      <nav
        aria-label="Ashram navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800 pb-safe"
      >
        <div className="max-w-5xl mx-auto px-2 sm:px-6 grid grid-cols-4 items-center h-[64px]">
          <button
            type="button"
            onClick={() => onSelectTab(NavTab.HOME)}
            aria-current={activeTab === NavTab.HOME ? 'page' : undefined}
            className={navItemClass(activeTab === NavTab.HOME)}
          >
            <span
              className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-150 ${
                activeTab === NavTab.HOME
                  ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                  : 'bg-transparent'
              }`}
            >
              <HeartHandshake
                className="w-[21px] h-[21px]"
                strokeWidth={activeTab === NavTab.HOME ? 2.4 : 1.9}
              />
              {availableDonationsCount > 0 && (
                <span className="absolute -top-0.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                  {availableDonationsCount > 9 ? '9+' : availableDonationsCount}
                </span>
              )}
            </span>
            <span className="text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
              Available
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab(NavTab.REPORTS)}
            aria-current={activeTab === NavTab.REPORTS ? 'page' : undefined}
            className={navItemClass(activeTab === NavTab.REPORTS)}
          >
            <span
              className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-150 ${
                activeTab === NavTab.REPORTS
                  ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                  : 'bg-transparent'
              }`}
            >
              <PackageCheck
                className="w-[21px] h-[21px]"
                strokeWidth={activeTab === NavTab.REPORTS ? 2.4 : 1.9}
              />
            </span>
            <span className="text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
              Pickups
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab(NavTab.NOTIFICATIONS)}
            aria-current={activeTab === NavTab.NOTIFICATIONS ? 'page' : undefined}
            className={navItemClass(activeTab === NavTab.NOTIFICATIONS)}
          >
            <span
              className={`relative flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-150 ${
                activeTab === NavTab.NOTIFICATIONS
                  ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                  : 'bg-transparent'
              }`}
            >
              <Bell
                className="w-[21px] h-[21px]"
                strokeWidth={activeTab === NavTab.NOTIFICATIONS ? 2.4 : 1.9}
              />
              {unreadCount > 0 && (
                <span
                  aria-label={`${unreadCount} unread notifications`}
                  className="absolute -top-0.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none"
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </span>
            <span className="text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
              Alerts
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab(NavTab.PROFILE)}
            aria-current={activeTab === NavTab.PROFILE ? 'page' : undefined}
            className={navItemClass(activeTab === NavTab.PROFILE)}
          >
            <span
              className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors duration-150 ${
                activeTab === NavTab.PROFILE
                  ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                  : 'bg-transparent'
              }`}
            >
              <User
                className="w-[21px] h-[21px]"
                strokeWidth={activeTab === NavTab.PROFILE ? 2.4 : 1.9}
              />
            </span>
            <span className="text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
              Profile
            </span>
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800 pb-safe"
    >
      <div className="max-w-5xl mx-auto px-1.5 sm:px-6 grid grid-cols-6 items-center h-[64px]">
        {/* Home */}
        <button
          type="button"
          onClick={() => onSelectTab(NavTab.HOME)}
          aria-current={activeTab === NavTab.HOME ? 'page' : undefined}
          className={navItemClass(activeTab === NavTab.HOME)}
        >
          <span
            className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors duration-150 ${
              activeTab === NavTab.HOME
                ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                : 'bg-transparent'
            }`}
          >
            <Home className="w-[20px] h-[20px]" strokeWidth={activeTab === NavTab.HOME ? 2.4 : 1.9} />
          </span>
          <span className="text-[10px] sm:text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
            Home
          </span>
        </button>

        {/* Reports */}
        <button
          type="button"
          onClick={() => onSelectTab(NavTab.REPORTS)}
          aria-current={activeTab === NavTab.REPORTS ? 'page' : undefined}
          className={navItemClass(activeTab === NavTab.REPORTS)}
        >
          <span
            className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors duration-150 ${
              activeTab === NavTab.REPORTS
                ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                : 'bg-transparent'
            }`}
          >
            <BarChart3
              className="w-[20px] h-[20px]"
              strokeWidth={activeTab === NavTab.REPORTS ? 2.4 : 1.9}
            />
          </span>
          <span className="text-[10px] sm:text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
            Reports
          </span>
        </button>

        {/* Emphasized Add Action */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onSelectTab(NavTab.ADD)}
            aria-label="Add Food Entry"
            aria-current={activeTab === NavTab.ADD ? 'page' : undefined}
            className={`flex items-center justify-center w-11 h-11 rounded-2xl transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-offset-zinc-950 shadow-md ${
              activeTab === NavTab.ADD
                ? 'bg-emerald-800 dark:bg-emerald-500 text-white dark:text-zinc-950 shadow-emerald-900/20'
                : 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white shadow-emerald-800/25'
            }`}
          >
            <Plus className="w-6 h-6" strokeWidth={2.6} />
          </button>
        </div>

        {/* Donation */}
        <button
          type="button"
          onClick={() => onSelectTab(NavTab.DONATIONS)}
          aria-current={activeTab === NavTab.DONATIONS ? 'page' : undefined}
          className={navItemClass(activeTab === NavTab.DONATIONS)}
        >
          <span
            className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-colors duration-150 ${
              activeTab === NavTab.DONATIONS
                ? 'bg-sky-100/90 dark:bg-sky-950/80 text-sky-700 dark:text-sky-400'
                : 'bg-transparent'
            }`}
          >
            <HeartHandshake
              className="w-[20px] h-[20px]"
              strokeWidth={activeTab === NavTab.DONATIONS ? 2.4 : 1.9}
            />
          </span>
          <span
            className={`text-[10px] sm:text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap ${
              activeTab === NavTab.DONATIONS ? 'text-sky-700 dark:text-sky-400' : ''
            }`}
          >
            Donation
          </span>
        </button>

        {/* Alerts / Notifications */}
        <button
          type="button"
          onClick={() => onSelectTab(NavTab.NOTIFICATIONS)}
          aria-current={activeTab === NavTab.NOTIFICATIONS ? 'page' : undefined}
          className={navItemClass(activeTab === NavTab.NOTIFICATIONS)}
        >
          <span
            className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-colors duration-150 ${
              activeTab === NavTab.NOTIFICATIONS
                ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                : 'bg-transparent'
            }`}
          >
            <Bell
              className="w-[20px] h-[20px]"
              strokeWidth={activeTab === NavTab.NOTIFICATIONS ? 2.4 : 1.9}
            />
            {unreadCount > 0 && (
              <span
                aria-label={`${unreadCount} unread notifications`}
                className="absolute -top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none"
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </span>
          <span className="text-[10px] sm:text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
            Alerts
          </span>
        </button>

        {/* Profile */}
        <button
          type="button"
          onClick={() => onSelectTab(NavTab.PROFILE)}
          aria-current={activeTab === NavTab.PROFILE ? 'page' : undefined}
          className={navItemClass(activeTab === NavTab.PROFILE)}
        >
          <span
            className={`flex items-center justify-center w-10 h-7 rounded-full transition-colors duration-150 ${
              activeTab === NavTab.PROFILE
                ? 'bg-emerald-100/90 dark:bg-emerald-950/80'
                : 'bg-transparent'
            }`}
          >
            <User
              className="w-[20px] h-[20px]"
              strokeWidth={activeTab === NavTab.PROFILE ? 2.4 : 1.9}
            />
          </span>
          <span className="text-[10px] sm:text-[11px] font-medium mt-0.5 leading-none whitespace-nowrap">
            Profile
          </span>
        </button>
      </div>
    </nav>
  );
};
