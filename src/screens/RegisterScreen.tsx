import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { UserRole } from '../model/types';

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  organizationName: string;
  phone: string;
  location: string;
}

interface RegisterScreenProps {
  initialRole?: UserRole;
  onGoogleLogin: (preferredRole: UserRole) => Promise<{ error?: string }>;
  onRegister: (payload: RegisterPayload) => Promise<{ error?: string }>;
  onNavigateLogin: () => void;
  onNavigateAbout: () => void;
  onNavigateContact: () => void;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  initialRole = 'provider',
  onGoogleLogin,
  onRegister,
  onNavigateLogin,
  onNavigateAbout,
  onNavigateContact,
}) => {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGoogleClick = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      const res = await onGoogleLogin(role);
      if (res.error) setError(res.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError(
        role === 'ashram'
          ? 'Please enter the coordinator name (at least 2 characters).'
          : 'Please enter your full name (at least 2 characters).'
      );
      return;
    }
    if (role === 'ashram' && organizationName.trim().length < 2) {
      setError('Please enter your Ashram or shelter name.');
      return;
    }
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onRegister({
        name: name.trim(),
        email: trimmedEmail,
        password,
        role,
        organizationName: organizationName.trim(),
        phone: phone.trim(),
        location: location.trim() || (role === 'ashram' ? 'Ashram Main Gate' : 'Main Kitchen'),
      });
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
        <button
          type="button"
          onClick={onNavigateLogin}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 mb-6 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Login
        </button>

        <div className="flex items-center gap-3.5 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <Leaf className="w-6 h-6" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              {role === 'ashram' ? 'Register Ashram' : 'Create Account'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {role === 'ashram'
                ? 'Receive live surplus food donations from nearby providers.'
                : 'Track food expiry dates and donate surplus meals to Ashrams.'}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-7 border border-zinc-200/80 dark:border-zinc-800 space-y-5">
          {/* Account Role Switcher */}
          <div>
            <span className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
              Account Type
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-800/90">
              <button
                type="button"
                onClick={() => setRole('provider')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  role === 'provider'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
                Food Provider
              </button>
              <button
                type="button"
                onClick={() => setRole('ashram')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  role === 'ashram'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                Ashram / Shelter
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleGoogleClick}
            className="w-full h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all"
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
              {role === 'ashram' ? 'Sign up Ashram with Google' : 'Sign up with Google'}
            </span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
            <span className="px-3 text-xs text-zinc-400 dark:text-zinc-500">or with email</span>
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {role === 'ashram' && (
              <div>
                <label
                  htmlFor="reg-org"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Ashram / Shelter Name *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-org"
                    type="text"
                    maxLength={120}
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="e.g., Shanti Niketan Ashram"
                    className="w-full h-12 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="reg-name"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                {role === 'ashram' ? 'Coordinator Name *' : 'Full Name *'}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={role === 'ashram' ? 'Ananya Sharma' : 'Jordan Patel'}
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Contact Phone
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-phone"
                    type="tel"
                    maxLength={32}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-12 pl-10 pr-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-location"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  {role === 'ashram' ? 'Ashram Address' : 'Kitchen / Location'}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-location"
                    type="text"
                    maxLength={120}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={role === 'ashram' ? 'Temple Road, Sector 4' : 'Main Kitchen'}
                    className="w-full h-12 pl-10 pr-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Email *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={role === 'ashram' ? 'care@shantiashram.org' : 'jordan@kitchen.org'}
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-12 pl-10 pr-12 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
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

            <div>
              <label
                htmlFor="reg-confirm"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Confirm Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-12 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-60 text-white dark:text-zinc-950 font-semibold text-sm transition-colors"
            >
              {isSubmitting
                ? 'Creating Account...'
                : role === 'ashram'
                  ? 'Register Ashram Account'
                  : 'Create Provider Account'}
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
