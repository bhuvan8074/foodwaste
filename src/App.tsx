import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Leaf, Loader2, X } from 'lucide-react';
import { onAuthStateChanged, User as FirebaseAuthUser } from 'firebase/auth';
import { auth } from './firebase';
import {
  AcceptorClaimDetails,
  cancelDonationInCloud,
  claimDonationInCloud,
  clearUserCloudDatabase,
  createFoodWasteReport,
  deleteReportInCloud,
  DonationRequestDetails,
  ensureUserProfile,
  logoutFirebase,
  mapAuthError,
  markAllNotificationsReadInCloud,
  markDonationCompletedByProviderInCloud,
  markDonationPickedUpInCloud,
  markNotificationReadInCloud,
  publishDonationFromReport,
  registerWithEmail,
  releaseDonationClaimInCloud,
  signInWithEmail,
  signInWithGoogle,
  subscribeToAshramDonations,
  subscribeToAvailableDonations,
  subscribeToNotifications,
  subscribeToProviderDonations,
  subscribeToReports,
  subscribeToUserProfile,
  syncExpiryNotificationsInCloud,
  updateReportStatusInCloud,
  updateUserProfileInCloud,
  updateUserSettingsInCloud,
} from './firebase/FirebaseRepository';
import {
  AppNotification,
  AppRoute,
  AppSettings,
  DonationOffer,
  DonationOfferStatus,
  FoodWasteReport,
  FreshnessStatus,
  NavTab,
  PublicRoute,
  User,
  UserRole,
  WasteStatus,
} from './model/types';
import {
  calculateDashboardStats,
  getFoodFreshness,
} from './data/repository';
import { BottomNavigationBar } from './components/BottomNavigationBar';
import { DonateToAshramModal } from './components/DonateToAshramModal';
import { ReportDetailSheet } from './components/ReportDetailSheet';
import { LoginScreen } from './screens/LoginScreen';
import { RegisterPayload, RegisterScreen } from './screens/RegisterScreen';
import { PublicInfoScreen } from './screens/PublicInfoScreen';
import { HomeScreen } from './screens/HomeScreen';
import { AshramDashboardScreen } from './screens/AshramDashboardScreen';
import { ReportScreen, SubmitFoodReportPayload } from './screens/ReportScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { DonationConfirmationInfo, DonationScreen } from './screens/DonationScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { ProfileScreen } from './screens/ProfileScreen';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  displayUnit: 'kg',
  dailyReminder: true,
  donationAlerts: true,
};

const PUBLIC_ROUTES = new Set<PublicRoute>(['login', 'signup', 'about', 'contact']);
const PROTECTED_ROUTES = new Set<string>([
  'dashboard',
  'records',
  'reports',
  'history',
  'add',
  'donations',
  'notifications',
  'profile',
  'settings',
]);

function parseRouteFromLocation(): AppRoute {
  const hashClean = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase().trim();
  const pathClean = window.location.pathname.replace(/^\/+/, '').split('/')[0].toLowerCase().trim();
  const candidate = hashClean || pathClean;

  if (PUBLIC_ROUTES.has(candidate as PublicRoute)) {
    return candidate as PublicRoute;
  }
  if (PROTECTED_ROUTES.has(candidate)) {
    return candidate as AppRoute;
  }
  return 'dashboard';
}

function isPublicRoute(route: AppRoute): route is PublicRoute {
  return PUBLIC_ROUTES.has(route as PublicRoute);
}

function routeToNavTab(route: AppRoute): NavTab {
  switch (route) {
    case 'records':
    case 'reports':
    case 'history':
      return NavTab.REPORTS;
    case 'add':
      return NavTab.ADD;
    case 'donations':
      return NavTab.DONATIONS;
    case 'notifications':
      return NavTab.NOTIFICATIONS;
    case 'profile':
    case 'settings':
      return NavTab.PROFILE;
    case 'dashboard':
    default:
      return NavTab.HOME;
  }
}

function navTabToRoute(tab: NavTab): AppRoute {
  switch (tab) {
    case NavTab.REPORTS:
      return 'reports';
    case NavTab.ADD:
      return 'add';
    case NavTab.DONATIONS:
      return 'donations';
    case NavTab.NOTIFICATIONS:
      return 'notifications';
    case NavTab.PROFILE:
      return 'profile';
    case NavTab.HOME:
    default:
      return 'dashboard';
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromLocation());
  const [redirectNotice, setRedirectNotice] = useState<string | null>(null);
  const [signupInitialRole, setSignupInitialRole] = useState<UserRole>('provider');

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUser | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [reports, setReports] = useState<FoodWasteReport[]>([]);
  const [providerDonations, setProviderDonations] = useState<DonationOffer[]>([]);
  const [availableDonations, setAvailableDonations] = useState<DonationOffer[]>([]);
  const [ashramDonations, setAshramDonations] = useState<DonationOffer[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [donatingReport, setDonatingReport] = useState<FoodWasteReport | null>(null);
  const [donationConfirmation, setDonationConfirmation] =
    useState<DonationConfirmationInfo | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const formatActionError = useCallback((err: unknown, fallback: string): string => {
    let raw = err instanceof Error ? err.message : fallback;
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed?.error) {
        const pathInfo = parsed.path ? ` [${parsed.path}]` : '';
        raw = `${parsed.error}${pathInfo}`;
      }
    } catch {
      // Plain text message
    }
    return raw || fallback;
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, replace = false) => {
    const targetHash = `#/${nextRoute}`;
    try {
      if (window.location.hash !== targetHash) {
        if (replace) {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}${targetHash}`
          );
        } else {
          window.location.hash = targetHash;
        }
      }
    } catch {
      // Fallback to in-memory route state if history/hash is restricted
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Listen to browser hash/history navigation
  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);

  // Subscribe to Firebase Authentication state & isolate state across account switches
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setCurrentUser(null);
      setReports([]);
      setProviderDonations([]);
      setAvailableDonations([]);
      setAshramDonations([]);
      setNotifications([]);
      setNotificationsLoaded(false);
      setSelectedReportId(null);
      setDonatingReport(null);
      setDonationConfirmation(null);
      setSettings(DEFAULT_SETTINGS);
      setFirebaseUser(fbUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Route Guard: enforce protected vs public routes
  useEffect(() => {
    if (!authReady) return;

    if (!firebaseUser) {
      if (!isPublicRoute(route)) {
        const requestedProtected = window.location.hash.length > 2;
        if (requestedProtected) {
          setRedirectNotice('Please log in to access your private dashboard and records.');
        }
        navigate('login', true);
      }
      return;
    }

    if (route === 'login' || route === 'signup') {
      setRedirectNotice(null);
      navigate('dashboard', true);
    }
  }, [authReady, firebaseUser, route, navigate]);

  // Attach user-specific & role-specific Cloud Firestore listeners ONLY when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      return;
    }

    const activeUid = firebaseUser.uid;
    let cancelled = false;
    let unsubProfile: (() => void) | null = null;
    let unsubReports: (() => void) | null = null;
    let unsubProviderDonations: (() => void) | null = null;
    let unsubAvailableDonations: (() => void) | null = null;
    let unsubAshramDonations: (() => void) | null = null;
    let unsubNotifications: (() => void) | null = null;

    const bootstrap = async () => {
      try {
        const { user, settings: loadedSettings } = await ensureUserProfile(firebaseUser);
        if (cancelled || auth.currentUser?.uid !== activeUid) return;
        setCurrentUser(user);
        setSettings(loadedSettings);

        unsubProfile = subscribeToUserProfile(
          activeUid,
          (updatedUser, updatedSettings) => {
            if (cancelled) return;
            setCurrentUser(updatedUser);
            setSettings(updatedSettings);
          },
          (err) => {
            if (!cancelled) setFatalError(err);
          }
        );

        unsubNotifications = subscribeToNotifications(
          activeUid,
          (nextNotifications) => {
            if (!cancelled) {
              setNotifications(nextNotifications);
              setNotificationsLoaded(true);
            }
          },
          (err) => {
            if (!cancelled) setFatalError(err);
          }
        );

        if (user.role === 'ashram') {
          unsubAvailableDonations = subscribeToAvailableDonations(
            (nextAvailable) => {
              if (!cancelled) setAvailableDonations(nextAvailable);
            },
            (err) => {
              if (!cancelled) setFatalError(err);
            }
          );

          unsubAshramDonations = subscribeToAshramDonations(
            activeUid,
            (nextMine) => {
              if (!cancelled) setAshramDonations(nextMine);
            },
            (err) => {
              if (!cancelled) setFatalError(err);
            }
          );
        } else {
          unsubReports = subscribeToReports(
            activeUid,
            (nextReports) => {
              if (!cancelled) setReports(nextReports);
            },
            (err) => {
              if (!cancelled) setFatalError(err);
            }
          );

          unsubProviderDonations = subscribeToProviderDonations(
            activeUid,
            (nextDonations) => {
              if (!cancelled) setProviderDonations(nextDonations);
            },
            (err) => {
              if (!cancelled) setFatalError(err);
            }
          );
        }
      } catch (err) {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
      unsubProfile?.();
      unsubReports?.();
      unsubProviderDonations?.();
      unsubAvailableDonations?.();
      unsubAshramDonations?.();
      unsubNotifications?.();
    };
  }, [authReady, firebaseUser]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Auto-dismiss transient toast
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Automatically check short-term & long-term expiry dates for Food Providers
  useEffect(() => {
    if (
      !firebaseUser ||
      !currentUser ||
      currentUser.role !== 'provider' ||
      !notificationsLoaded ||
      reports.length === 0
    ) {
      return;
    }

    const runExpiryCheck = () => {
      void syncExpiryNotificationsInCloud(
        firebaseUser.uid,
        reports,
        notifications,
        providerDonations
      )
        .then((triggered) => {
          if (triggered.length === 0) return;
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            window.Notification.permission === 'granted'
          ) {
            for (const item of triggered.slice(0, 3)) {
              try {
                new window.Notification(item.title, { body: item.message });
              } catch {
                // Ignore browser notification errors in restricted environments
              }
            }
          }
          setToastMessage(
            triggered.length === 1
              ? triggered[0].title
              : `${triggered.length} food expiry reminders added to Alerts`
          );
        })
        .catch((err) => {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        });
    };

    runExpiryCheck();
    const intervalId = window.setInterval(runExpiryCheck, 10 * 60 * 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        runExpiryCheck();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [firebaseUser, currentUser, notificationsLoaded, reports, notifications, providerDonations]);

  const stats = useMemo(() => calculateDashboardStats(reports), [reports]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );
  const selectedReport = useMemo(
    () => (selectedReportId ? reports.find((r) => r.id === selectedReportId) ?? null : null),
    [reports, selectedReportId]
  );
  const selectedReportDonation = useMemo(() => {
    if (!selectedReport) return undefined;
    return providerDonations.find(
      (d) =>
        d.reportId === selectedReport.id && d.status !== DonationOfferStatus.CANCELLED
    );
  }, [selectedReport, providerDonations]);

  const handleGoogleLogin = async (preferredRole: UserRole): Promise<{ error?: string }> => {
    try {
      await signInWithGoogle(preferredRole);
      setRedirectNotice(null);
      navigate('dashboard', true);
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  };

  const handleEmailLogin = async (
    email: string,
    password: string
  ): Promise<{ error?: string }> => {
    try {
      await signInWithEmail(email, password);
      setRedirectNotice(null);
      navigate('dashboard', true);
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  };

  const handleRegister = async (payload: RegisterPayload): Promise<{ error?: string }> => {
    try {
      await registerWithEmail(payload);
      setRedirectNotice(null);
      navigate('dashboard', true);
      setToastMessage(
        payload.role === 'ashram'
          ? 'Ashram account created! Welcome to the Ashram Portal.'
          : 'Account created! Welcome to your dashboard.'
      );
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  };

  const handleLogout = async () => {
    await logoutFirebase();
    setRedirectNotice(null);
    navigate('login', true);
  };

  const handleSubmitReport = async (payload: SubmitFoodReportPayload) => {
    if (!firebaseUser || !currentUser) return;
    try {
      await createFoodWasteReport(firebaseUser.uid, payload);
      const freshness = getFoodFreshness(payload);

      if (
        freshness &&
        freshness.status !== FreshnessStatus.FRESH &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          new window.Notification(
            freshness.status === FreshnessStatus.EXPIRED
              ? `Expired food: ${payload.foodName}`
              : `Expiring soon: ${payload.foodName}`,
            { body: `${payload.foodName} — ${freshness.label}` }
          );
        } catch {
          // Ignore browser notification errors in restricted environments
        }
      }

      navigate('reports');
      setToastMessage(
        freshness?.status === FreshnessStatus.EXPIRED
          ? `${payload.foodName} added — marked Expired (${freshness.label})`
          : `${payload.foodName} added successfully · ${freshness?.label || 'Tracking active'}`
      );
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleConfirmDonate = async (
    report: FoodWasteReport,
    details: DonationRequestDetails
  ) => {
    if (!firebaseUser || !currentUser) return;
    try {
      await publishDonationFromReport(firebaseUser.uid, currentUser, report, details);
      setDonationConfirmation({
        foodName: report.foodName,
        pickupLocation: details.pickupLocation,
        contactPhone: details.contactPhone,
      });
      setToastMessage(`Donation submitted for ${report.foodName}`);
      navigate('donations');
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleMarkDonatedByProvider = async (donation: DonationOffer) => {
    if (!firebaseUser) return;
    setActionError(null);
    try {
      await markDonationCompletedByProviderInCloud(firebaseUser.uid, donation);
      setToastMessage(`${donation.foodName} marked as Picked Up!`);
    } catch (err) {
      setActionError(formatActionError(err, 'Could not mark donation as Picked Up.'));
    }
  };

  const handleCancelDonation = async (donation: DonationOffer) => {
    if (!firebaseUser) return;
    setActionError(null);
    try {
      await cancelDonationInCloud(firebaseUser.uid, donation);
      setToastMessage(`Cancelled donation request for ${donation.foodName}`);
    } catch (err) {
      setActionError(formatActionError(err, 'Could not cancel donation request.'));
    }
  };

  const handleClaimDonation = async (
    donation: DonationOffer,
    details: AcceptorClaimDetails
  ) => {
    if (!currentUser) return;
    setActionError(null);
    try {
      await claimDonationInCloud(currentUser, donation, details);
      setToastMessage(`Accepted ${donation.foodName} — your details were sent to the provider`);
    } catch (err) {
      throw new Error(formatActionError(err, 'Could not accept donation. Please try again.'));
    }
  };

  const handleMarkPickedUp = async (donation: DonationOffer) => {
    if (!currentUser) return;
    setActionError(null);
    try {
      await markDonationPickedUpInCloud(currentUser, donation);
      setToastMessage(`Marked ${donation.foodName} as Picked Up!`);
    } catch (err) {
      setActionError(formatActionError(err, 'Could not mark donation as Picked Up.'));
    }
  };

  const handleReleaseDonation = async (donation: DonationOffer) => {
    if (!currentUser) return;
    setActionError(null);
    try {
      await releaseDonationClaimInCloud(currentUser, donation);
      setToastMessage(`Released ${donation.foodName} back to Available pool`);
    } catch (err) {
      setActionError(formatActionError(err, 'Could not release donation claim.'));
    }
  };

  const handleUpdateStatus = async (reportId: string, newStatus: WasteStatus) => {
    if (!firebaseUser) return;
    const target = reports.find((r) => r.id === reportId);
    if (!target || target.status === WasteStatus.COMPLETED) return;
    try {
      await updateReportStatusInCloud(firebaseUser.uid, target, newStatus);
      setToastMessage(
        newStatus === WasteStatus.CONSUMED
          ? `Marked ${target.foodName} as Consumed`
          : newStatus === WasteStatus.WASTED
            ? `Moved ${target.foodName} to Expired / Waste`
            : `Status updated to ${newStatus}`
      );
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    if (!firebaseUser) return;
    try {
      await deleteReportInCloud(firebaseUser.uid, reportId);
      setToastMessage('Entry removed');
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    if (!firebaseUser) return;
    const target = notifications.find((n) => n.id === notifId);
    if (!target || target.read) return;
    try {
      await markNotificationReadInCloud(firebaseUser.uid, notifId);
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleMarkAllRead = async () => {
    if (!firebaseUser) return;
    try {
      await markAllNotificationsReadInCloud(firebaseUser.uid, notifications);
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleUpdateProfile = async (
    updates: Partial<
      Pick<User, 'name' | 'email' | 'location' | 'organizationName' | 'phone' | 'avatarUrl'>
    >
  ) => {
    if (!firebaseUser) return;
    try {
      await updateUserProfileInCloud(firebaseUser.uid, updates);
      setToastMessage('Profile updated');
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    setSettings(next);
    if (!firebaseUser) return;
    try {
      await updateUserSettingsInCloud(firebaseUser.uid, next);
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleResetDatabase = async () => {
    if (!firebaseUser) return;
    try {
      await clearUserCloudDatabase(firebaseUser.uid, reports, notifications);
      setSelectedReportId(null);
      setToastMessage('Your personal records were cleared.');
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  // Initial Auth Loading State
  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F5F7F6] dark:bg-[#0E1311]">
        <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center">
          <Leaf className="w-6 h-6" />
        </div>
        <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  // Public Pages (Accessible without authentication)
  if (!firebaseUser) {
    if (route === 'about' || route === 'contact') {
      return (
        <PublicInfoScreen
          page={route}
          onNavigateLogin={() => {
            setRedirectNotice(null);
            navigate('login');
          }}
          onNavigateSignUp={() => {
            setRedirectNotice(null);
            navigate('signup');
          }}
          onSwitchPage={(next) => navigate(next)}
        />
      );
    }

    if (route === 'signup') {
      return (
        <RegisterScreen
          initialRole={signupInitialRole}
          onGoogleLogin={handleGoogleLogin}
          onRegister={handleRegister}
          onNavigateLogin={() => {
            setRedirectNotice(null);
            navigate('login');
          }}
          onNavigateAbout={() => navigate('about')}
          onNavigateContact={() => navigate('contact')}
        />
      );
    }

    return (
      <LoginScreen
        redirectNotice={redirectNotice}
        onGoogleLogin={handleGoogleLogin}
        onEmailLogin={handleEmailLogin}
        onNavigateRegister={(initialRole) => {
          setSignupInitialRole(initialRole || 'provider');
          setRedirectNotice(null);
          navigate('signup');
        }}
        onNavigateAbout={() => navigate('about')}
        onNavigateContact={() => navigate('contact')}
      />
    );
  }

  // Loading Personal Profile from Firestore
  if (!currentUser) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F5F7F6] dark:bg-[#0E1311]">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-700 dark:text-emerald-400" />
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loading your workspace...
        </p>
      </div>
    );
  }

  const isAshram = currentUser.role === 'ashram';
  const rawTab = routeToNavTab(route);
  const activeTab =
    isAshram && (rawTab === NavTab.ADD || rawTab === NavTab.DONATIONS) ? NavTab.HOME : rawTab;

  return (
    <div className="min-h-screen bg-[#F5F7F6] dark:bg-[#0E1311] text-zinc-900 dark:text-zinc-100">
      {/* Main Scrollable Protected Content */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-28">
        {isAshram ? (
          <>
            {(activeTab === NavTab.HOME || activeTab === NavTab.REPORTS) && (
              <AshramDashboardScreen
                user={currentUser}
                mode={activeTab === NavTab.REPORTS ? 'pickups' : 'available'}
                availableDonations={availableDonations}
                myDonations={ashramDonations}
                displayUnit={settings.displayUnit}
                onSwitchMode={(next) =>
                  navigate(next === 'pickups' ? 'reports' : 'dashboard')
                }
                onOpenProfile={() => navigate('profile')}
                onClaimDonation={handleClaimDonation}
                onMarkPickedUp={handleMarkPickedUp}
                onReleaseDonation={handleReleaseDonation}
              />
            )}
          </>
        ) : (
          <>
            {activeTab === NavTab.HOME && (
              <HomeScreen
                user={currentUser}
                stats={stats}
                recentReports={reports}
                donations={providerDonations}
                displayUnit={settings.displayUnit}
                onOpenAddReport={() => navigate('add')}
                onOpenAllReports={() => navigate('reports')}
                onOpenDonations={() => navigate('donations')}
                onOpenNotifications={() => navigate('notifications')}
                onOpenProfile={() => navigate('profile')}
                onSelectReport={(r) => setSelectedReportId(r.id)}
                onMarkConsumed={(reportId) =>
                  void handleUpdateStatus(reportId, WasteStatus.CONSUMED)
                }
                onDonateReport={(report) => setDonatingReport(report)}
              />
            )}

            {activeTab === NavTab.REPORTS && (
              <ReportsScreen
                reports={reports}
                donations={providerDonations}
                displayUnit={settings.displayUnit}
                onSelectReport={(r) => setSelectedReportId(r.id)}
                onMarkConsumed={(reportId) =>
                  void handleUpdateStatus(reportId, WasteStatus.CONSUMED)
                }
                onDonateReport={(report) => setDonatingReport(report)}
                onOpenAddReport={() => navigate('add')}
              />
            )}

            {activeTab === NavTab.ADD && (
              <ReportScreen userId={currentUser.id} onSubmitReport={handleSubmitReport} />
            )}

            {activeTab === NavTab.DONATIONS && (
              <DonationScreen
                reports={reports}
                donations={providerDonations}
                confirmation={donationConfirmation}
                onDismissConfirmation={() => setDonationConfirmation(null)}
                onDonateReport={(report) => setDonatingReport(report)}
                onMarkDonated={handleMarkDonatedByProvider}
                onCancelDonation={handleCancelDonation}
                onSelectReport={(r) => setSelectedReportId(r.id)}
                onOpenAddFood={() => navigate('add')}
              />
            )}
          </>
        )}

        {activeTab === NavTab.NOTIFICATIONS && (
          <NotificationsScreen
            notifications={notifications}
            onMarkRead={handleMarkNotificationRead}
            onMarkAllRead={handleMarkAllRead}
          />
        )}

        {activeTab === NavTab.PROFILE && (
          <ProfileScreen
            user={currentUser}
            stats={stats}
            reports={reports}
            ashramDonations={ashramDonations}
            settings={settings}
            initialOpenSettings={route === 'settings'}
            onSettingsOpenChange={(open) => navigate(open ? 'settings' : 'profile', true)}
            onUpdateProfile={handleUpdateProfile}
            onUpdateSettings={handleUpdateSettings}
            onResetDatabase={handleResetDatabase}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl bg-rose-700 text-white text-xs sm:text-sm font-medium shadow-xl flex items-center gap-2.5 max-w-[92vw]"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="break-words">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded-lg hover:bg-rose-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Transient Confirmation Toast */}
      {toastMessage && !actionError && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs sm:text-sm font-medium shadow-lg flex items-center gap-2 whitespace-nowrap max-w-[90vw] truncate"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-700 shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* Report Detail Bottom Sheet (Provider) */}
      {!isAshram && (
        <ReportDetailSheet
          report={selectedReport}
          donation={selectedReportDonation}
          onClose={() => setSelectedReportId(null)}
          onUpdateStatus={handleUpdateStatus}
          onDonate={(report) => setDonatingReport(report)}
          onMarkDonated={(d) => void handleMarkDonatedByProvider(d)}
          onCancelDonation={(d) => void handleCancelDonation(d)}
          onDelete={handleDeleteReport}
        />
      )}

      {/* Donate Food Modal (Provider) */}
      {!isAshram && (
        <DonateToAshramModal
          report={donatingReport}
          onClose={() => setDonatingReport(null)}
          onConfirm={handleConfirmDonate}
        />
      )}

      {/* Persistent Mobile Bottom Navigation */}
      <BottomNavigationBar
        role={currentUser.role}
        activeTab={activeTab}
        onSelectTab={(tab) => navigate(navTabToRoute(tab))}
        unreadCount={unreadCount}
        availableDonationsCount={isAshram ? availableDonations.length : 0}
      />
    </div>
  );
}
