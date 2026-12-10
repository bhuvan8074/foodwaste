import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  Lock,
  Mail,
  UtensilsCrossed,
} from 'lucide-react';
import { UserRole } from '../model/types';

interface LoginScreenProps {
  redirectNotice?: string | null;
  onGoogleLogin: (preferredRole: UserRole) => Promise<{ error?: string }>;
  onEmailLogin: (email: string, password: string) => Promise<{ error?: string }>;
  onNavigateRegister: (initialRole?: UserRole) => void;
  onNavigateAbout: () => void;
  onNavigateContact: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  redirectNotice,
  onGoogleLogin,
  onEmailLogin,
  onNavigateRegister,
  onNavigateAbout,
  onNavigateContact,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('provider');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGoogleClick = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      const res = await onGoogleLogin(selectedRole);
      if (res.error) setError(res.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onEmailLogin(trimmedEmail, password);
      if (res.error) {
        setError(res.error);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-5 py-10 bg-[#F5F7F6] dark:bg-[#0E1311]">
      <div className="w-full max-w-md mx-auto">
        {/* App Emblem */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="w-14 h-14 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-lg shadow-emerald-900/15 mb-4">
            <Leaf className="w-7 h-7" strokeWidth={2.2} />
          </div>
          <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
            Food Waste Management System
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
            {selectedRole === 'ashram'
              ? 'Ashram Portal — Receive and claim surplus food donations in real time.'
              : 'Track expiry dates, prevent spoilage, and donate surplus food to Ashrams.'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-7 border border-zinc-200/80 dark:border-zinc-800 space-y-5">
          {/* Role Selector */}
          <div>
            <span className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
              Sign in as
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-800/90">
              <button
                type="button"
                onClick={() => setSelectedRole('provider')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  selectedRole === 'provider'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
                Food Provider
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('ashram')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  selectedRole === 'ashram'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                Ashram / Shelter
              </button>
            </div>
          </div>

          {redirectNotice && !error && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 text-xs sm:text-sm text-amber-800 dark:text-amber-300"
            >
              {redirectNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {/* Primary Google Sign-In */}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleGoogleClick}
            className="w-full h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1H12v2.92h5.35c-.24 1.48-1.64 4.35-5.35 4.35-3.22 0-5.85-2.67-5.85-5.97s2.63-5.97 5.85-5.97c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.89 14.54 3 12 3 6.97 3 2.9 7.07 2.9 12.4S6.97 21.8 12 21.8c5.25 0 8.73-3.69 8.73-8.89 0-.6-.07-1.2-.18-1.81z"
                />
              </svg>
            )}
            <span>
              Continue with Google {selectedRole === 'ashram' ? '(Ashram)' : ''}
            </span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
            <span className="px-3 text-xs text-zinc-400 dark:text-zinc-500">or with email</span>
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={selectedRole === 'ashram' ? 'coordinator@ashram.org' : 'name@organization.org'}
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-12 pl-10 pr-12 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-12 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-60 text-white dark:text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <span>Login with Email</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onNavigateRegister(selectedRole)}
              className="w-full h-12 rounded-xl bg-zinc-100 hover:bg-zinc-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 font-semibold text-sm transition-colors"
            >
              {selectedRole === 'ashram' ? 'Register Ashram Account' : 'Create Provider Account'}
            </button>
          </form>
        </div>

        {/* Public Page Links */}
        <div className="mt-6 flex items-center justify-center gap-6 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={onNavigateAbout}
            className="hover:text-zinc-900 dark:hover:text-zinc-100 py-2"
          >
            About
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onNavigateContact}
            className="hover:text-zinc-900 dark:hover:text-zinc-100 py-2"
          >
            Contact
          </button>
        </div>
      </div>
    </div>
  );
};
