import React from 'react';
import { LucideIcon } from 'lucide-react';

interface DashboardCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: LucideIcon;
  tone: 'amber' | 'emerald' | 'sky' | 'slate';
  onClick?: () => void;
}

const TONE_STYLES: Record<DashboardCardProps['tone'], { iconWrap: string; accentText: string }> = {
  amber: {
    iconWrap: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    accentText: 'text-amber-700 dark:text-amber-400',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    accentText: 'text-emerald-700 dark:text-emerald-400',
  },
  sky: {
    iconWrap: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    accentText: 'text-sky-700 dark:text-sky-400',
  },
  slate: {
    iconWrap: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    accentText: 'text-zinc-700 dark:text-zinc-300',
  },
};

export const DashboardCard: React.FC<DashboardCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
  onClick,
}) => {
  const styles = TONE_STYLES[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left bg-white dark:bg-zinc-900 rounded-2xl p-4 border border-zinc-200/80 dark:border-zinc-800 transition-colors duration-150 hover:border-zinc-300 dark:hover:border-zinc-700 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-[13px] font-medium text-zinc-600 dark:text-zinc-400 truncate">
          {title}
        </span>
        <span
          className={`flex items-center justify-center w-9 h-9 rounded-xl shrink-0 ${styles.iconWrap}`}
          aria-hidden="true"
        >
          <Icon className="w-[18px] h-[18px]" strokeWidth={2.1} />
        </span>
      </div>
      <div className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums leading-tight">
        {value}
      </div>
      <p className={`text-xs mt-1 truncate ${styles.accentText}`}>{subtitle}</p>
    </button>
  );
};
