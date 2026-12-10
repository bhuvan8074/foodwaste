import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  FileBarChart2,
  HeartHandshake,
  Sprout,
} from 'lucide-react';
import { AppNotification, NotificationType } from '../model/types';
import { formatRelativeTimestamp } from '../data/repository';

interface NotificationsScreenProps {
  notifications: AppNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}

function getNotificationIcon(type: NotificationType, title = '') {
  switch (type) {
    case NotificationType.EXPIRY_REMINDER: {
      const lower = title.toLowerCase();
      const isExpired = lower.startsWith('expired') || lower.startsWith('moved to food waste');
      return {
        Icon: isExpired ? AlertTriangle : CalendarClock,
        tone: isExpired
          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
      };
    }
    case NotificationType.REPORT_SUBMITTED:
      return {
        Icon: CheckCircle2,
        tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
      };
    case NotificationType.DONATION_RECORDED:
      return {
        Icon: HeartHandshake,
        tone: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
      };
    case NotificationType.IMPACT_MILESTONE:
      return {
        Icon: Sprout,
        tone: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
      };
    case NotificationType.WEEKLY_SUMMARY:
      return {
        Icon: FileBarChart2,
        tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
      };
    case NotificationType.REMINDER:
    default:
      return {
        Icon: CalendarClock,
        tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
      };
  }
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  notifications,
  onMarkRead,
  onMarkAllRead,
}) => {
  const unreadCount = notifications.filter((n) => !n.read).length;
  const supportsBrowserNotif =
    typeof window !== 'undefined' && 'Notification' in window;
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(
    supportsBrowserNotif ? window.Notification.permission : 'denied'
  );

  const handleEnableBrowserAlerts = async () => {
    if (!supportsBrowserNotif) return;
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // Ignore browser permission request failures in restricted iframes
    }
  };

  return (
    <div className="space-y-5">
      <header className="pt-1 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Notifications
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
            {unreadCount > 0
              ? `${unreadCount} unread ${unreadCount === 1 ? 'update' : 'updates'}`
              : 'You are all caught up.'}
            {supportsBrowserNotif && browserPermission === 'granted' && (
              <span> · Browser alerts enabled</span>
            )}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all read
          </button>
        )}
      </header>

      {supportsBrowserNotif && browserPermission === 'default' && (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-4 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Get expiry alerts on your device
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Allow browser notifications so expiring food items alert you automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleEnableBrowserAlerts}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Enable Alerts
          </button>
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl p-8 border border-zinc-200/80 dark:border-zinc-800 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto mb-2">
            <Bell className="w-5 h-5" />
          </div>
          <p className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
            No notifications yet
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Expiry reminders and report updates will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((item) => {
            const { Icon, tone } = getNotificationIcon(item.type, item.title);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onMarkRead(item.id)}
                className={`w-full text-left rounded-2xl p-4 border transition-colors flex items-start gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  item.read
                    ? 'bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800'
                    : 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200/90 dark:border-emerald-900/80'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${tone}`}
                >
                  <Icon className="w-5 h-5" strokeWidth={2} />
                </span>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h2
                      className={`font-display text-sm leading-snug ${
                        item.read
                          ? 'font-semibold text-zinc-800 dark:text-zinc-200'
                          : 'font-bold text-zinc-900 dark:text-zinc-50'
                      }`}
                    >
                      {item.title}
                    </h2>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0 tabular-nums">
                      {formatRelativeTimestamp(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                    {item.message}
                  </p>
                  {!item.read && (
                    <span className="inline-block text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-2">
                      Unread · Tap to mark read
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
