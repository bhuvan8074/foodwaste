import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Leaf, Mail, ShieldCheck, Users } from 'lucide-react';

interface PublicInfoScreenProps {
  page: 'about' | 'contact';
  onNavigateLogin: () => void;
  onNavigateSignUp: () => void;
  onSwitchPage: (next: 'about' | 'contact') => void;
}

export const PublicInfoScreen: React.FC<PublicInfoScreenProps> = ({
  page,
  onNavigateLogin,
  onNavigateSignUp,
  onSwitchPage,
}) => {
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactError, setContactError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    if (contactName.trim().length < 2) {
      setContactError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setContactError('Please enter a valid email address.');
      return;
    }
    if (contactMessage.trim().length < 10) {
      setContactError('Please enter a message of at least 10 characters.');
      return;
    }
    setSubmitted(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div className="min-h-screen bg-[#F5F7F6] dark:bg-[#0E1311] px-5 py-8">
      <div className="w-full max-w-lg mx-auto space-y-6">
        {/* Top Navigation */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onNavigateLogin}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Login
          </button>

          <div className="flex items-center gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onSwitchPage('about')}
              className={`min-h-[40px] px-2 ${
                page === 'about'
                  ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-4'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              About
            </button>
            <button
              type="button"
              onClick={() => onSwitchPage('contact')}
              className={`min-h-[40px] px-2 ${
                page === 'contact'
                  ? 'text-emerald-700 dark:text-emerald-400 underline underline-offset-4'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Contact
            </button>
            <button
              type="button"
              onClick={onNavigateSignUp}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              Sign Up
            </button>
          </div>
        </div>

        {/* Brand Header */}
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <Leaf className="w-6 h-6" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              {page === 'about' ? 'About the System' : 'Contact Support'}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Food Waste Management System
            </p>
          </div>
        </div>

        {page === 'about' ? (
          <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 border border-zinc-200/80 dark:border-zinc-800 space-y-5">
            <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              Food Waste Management System helps households, kitchens, cafeterias, and community
              programs log surplus food and measure waste reduction progress from any mobile
              device.
            </p>

            <div className="space-y-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Strict Per-User Privacy
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Every account receives an isolated Cloud Firestore workspace tied to its unique
                    Firebase authentication ID and enforced by server-side security rules.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-zinc-50">
                    Real-Time Multi-User Tracking
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Sign in to access your personal dashboard, food waste logs, impact stats,
                    and notifications—never mixed with other users&apos; data.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onNavigateLogin}
                className="flex-1 h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
              >
                Login to Dashboard
              </button>
              <button
                type="button"
                onClick={onNavigateSignUp}
                className="flex-1 h-11 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-sm font-semibold"
              >
                Create Account
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 border border-zinc-200/80 dark:border-zinc-800 space-y-4">
            <div className="flex items-center gap-2.5 text-sm text-zinc-600 dark:text-zinc-400">
              <Mail className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Have a question about accounts or food waste tracking? Send us a note.</span>
            </div>

            {submitted && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Message received. Our support team will follow up by email.</span>
              </div>
            )}

            {contactError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300"
              >
                {contactError}
              </div>
            )}

            <form onSubmit={handleContactSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full h-11 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="alex@organization.org"
                  className="w-full h-11 px-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Tell us how we can help..."
                  className="w-full p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
              >
                Send Message
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
