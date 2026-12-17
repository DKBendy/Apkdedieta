import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import type { User } from 'firebase/auth';
import { AlertBanner } from './components/AlertBanner';
import { BmiReportTab } from './components/BmiReportTab';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardTab } from './components/DashboardTab';
import { GuidesTab } from './components/GuidesTab';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { OnboardingScreen } from './components/OnboardingScreen';
import {
  ProfileTab,
  type CloudAccountInfo,
  type CloudSyncStatus,
} from './components/ProfileTab';
import { SplashScreen } from './components/SplashScreen';
import { WeightTab } from './components/WeightTab';
import { isQuotaExceededError } from './firebase';
import {
  type CloudKnownDocs,
  createEmptyKnownDocs,
  initializeCloudSessionForUser,
  refreshAndCheckEmailVerified,
  resendAccountVerificationEmail,
  sendAccountPasswordReset,
  signInWithEmailPassword,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  signUpWithEmailPassword,
  subscribeToAuthState,
  subscribeToCloudState,
  syncStateDiffToCloud,
} from './services/cloudSync';
import type {
  AlertBannerState,
  AppState,
  BodyMeasurementLog,
  ExportActionMode,
  FavoriteMeal,
  FoodCatalogItem,
  LoggedFoodItem,
  MealCategory,
  ShoppingCategory,
  ShoppingListItem,
  SupplementItem,
  TabKey,
  UserProfile,
  WaterPreset,
  WeekdayIndex,
  WeeklyPlanItem,
  WeightLog,
  WorkoutLog,
} from './types/nutriflow';
import {
  calculateNutritionTargets,
  computeConsistencyAchievements,
  formatDateBR,
  generateAutoShoppingList,
  getDefaultState,
  getPreviousDateISO,
  getTodayISO,
  loadAppState,
  normalizeSearchText,
  parseBackupAppState,
  saveAppState,
  STORAGE_KEY,
} from './utils/calculations';
import { FOOD_CATALOG } from './data/foods';
import { exportBackupJson } from './utils/exportFiles';
import {
  cancelFastingNotification,
  ensureCapacitorNotificationPermission,
  isRunningInCapacitorNative,
  isWithinReminderWindow,
  playNotificationTone,
  registerWaterNotificationActionListener,
  scheduleCapacitorWaterReminders,
  scheduleFastingEndNotification,
  sendSystemNotification,
} from './utils/notifications';
import { clearAllProgressPhotos } from './utils/progressPhotosDb';

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  onConfirm: (() => void) | null;
}

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [splashPhase, setSplashPhase] = useState<'visible' | 'fading' | 'hidden'>('visible');
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    onConfirm: null,
  });
  const [alert, setAlert] = useState<AlertBannerState>({
    visible: false,
    title: '',
    message: '',
    mode: 'water',
  });

  const [pendingFoodSelection, setPendingFoodSelection] = useState<{
    foodId: string;
    qty: number;
    nonce: number;
  } | null>(null);
  const [pendingShortcutAction, setPendingShortcutAction] = useState<{
    type: 'barcode' | 'workout' | 'fasting';
    nonce: number;
  } | null>(null);
  const [hasDashboardModalOpen, setHasDashboardModalOpen] = useState(false);
  const [closeModalsSignal, setCloseModalsSignal] = useState(0);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authSession, setAuthSession] = useState<{
    user: User | null;
    verified: boolean;
    nonce: number;
  }>({ user: null, verified: false, nonce: 0 });
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [cloudSessionReady, setCloudSessionReady] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('local');
  const [cloudLastSyncedLabel, setCloudLastSyncedLabel] = useState<string | undefined>(undefined);
  const [cloudAuthBusy, setCloudAuthBusy] = useState(false);
  const [, setFatalCloudError] = useState<unknown>(null);

  const alertTimerRef = useRef<number | null>(null);
  const lastBackPressRef = useRef<number>(0);
  const appStateRef = useRef(appState);
  appStateRef.current = appState;
  const knownDocsRef = useRef<CloudKnownDocs>(createEmptyKnownDocs());
  const lastSyncedStateRef = useRef<AppState | null>(null);
  const lastSyncedJsonRef = useRef<string>('');
  const manualSignInRef = useRef(false);

  const formatSyncTime = () =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setSplashPhase('fading'), 1400);
    const hideTimer = window.setTimeout(() => setSplashPhase('hidden'), 1750);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    saveAppState(appState);
  }, [appState]);

  const showBanner = useCallback(
    (title: string, message: string, mode: 'water' | 'info' | 'sync' = 'water') => {
      setAlert({ visible: true, title, message, mode });
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
      alertTimerRef.current = window.setTimeout(() => {
        setAlert((prev) => ({ ...prev, visible: false }));
      }, 8000);
    },
    [],
  );

  const dismissBanner = useCallback(() => {
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
    }
    setAlert((prev) => ({ ...prev, visible: false }));
  }, []);

  // Escuta alterações do Firebase Auth (Google ou E-mail/Senha)
  useEffect(() => {
    const unsubAuth = subscribeToAuthState((user) => {
      if (!user) {
        setPendingVerificationEmail(null);
        setAuthSession((prev) => ({ user: null, verified: false, nonce: prev.nonce + 1 }));
        return;
      }
      if (!user.emailVerified) {
        setPendingVerificationEmail(user.email || '');
        setAuthSession((prev) => ({ user: null, verified: false, nonce: prev.nonce + 1 }));
        return;
      }
      setPendingVerificationEmail(null);
      setAuthSession((prev) => ({ user, verified: true, nonce: prev.nonce + 1 }));
    });
    return () => unsubAuth();
  }, []);

  // Sessão e Escuta em Tempo Real no Firestore para usuário verificado
  useEffect(() => {
    let active = true;
    let unsubCloud: (() => void) | null = null;
    const user = authSession.user;

    if (!user || !authSession.verified) {
      setFirebaseUser(null);
      setCloudSessionReady(false);
      setCloudSyncStatus('local');
      setCloudLastSyncedLabel(undefined);
      knownDocsRef.current = createEmptyKnownDocs();
      lastSyncedStateRef.current = null;
      lastSyncedJsonRef.current = '';
      return () => {};
    }

    setFirebaseUser(user);
    setCloudSessionReady(false);
    setCloudSyncStatus('connecting');

    initializeCloudSessionForUser(user, appStateRef.current)
      .then((session) => {
        if (!active) return;
        knownDocsRef.current = session.knownDocs;
        lastSyncedStateRef.current = session.mergedState;
        lastSyncedJsonRef.current = JSON.stringify(session.mergedState);
        setAppState(session.mergedState);
        setCloudSessionReady(true);
        setCloudSyncStatus('synced');
        setCloudLastSyncedLabel(formatSyncTime());

        if (manualSignInRef.current) {
          manualSignInRef.current = false;
          showBanner(
            session.hadCloudAccount ? 'Conta Conectada' : 'Sincronização Ativada',
            session.hadCloudAccount
              ? 'Seus dados da nuvem e deste aparelho foram combinados e sincronizados.'
              : 'Seus registros locais foram salvos com segurança na sua conta na nuvem.',
            'sync',
          );
        }

        unsubCloud = subscribeToCloudState(user, {
          knownDocs: knownDocsRef.current,
          onPatchFromCloud: (updater) => {
            setAppState((prev) => {
              const next = updater(prev);
              const nextJson = JSON.stringify(next);
              if (nextJson === JSON.stringify(prev)) {
                lastSyncedJsonRef.current = nextJson;
                return prev;
              }
              lastSyncedJsonRef.current = nextJson;
              lastSyncedStateRef.current = next;
              return next;
            });
            setCloudSyncStatus('synced');
            setCloudLastSyncedLabel(formatSyncTime());
          },
          onSyncError: (msg) => {
            setCloudSyncStatus('error');
            showBanner('Sincronização na Nuvem', msg, 'info');
          },
        });
      })
      .catch((error) => {
        if (!active) return;
        if (isQuotaExceededError(error)) {
          setCloudSyncStatus('error');
          showBanner(
            'Limite Diário Atingido',
            'A cota gratuita do Firestore foi excedida hoje. Seus dados continuam salvos localmente.',
            'info',
          );
          return;
        }
        setCloudSyncStatus('error');
        setFatalCloudError(() => {
          throw error;
        });
      });

    return () => {
      active = false;
      unsubCloud?.();
    };
  }, [authSession, showBanner]);

  // Envio incremental debounced das alterações locais para o Firestore
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !cloudSessionReady) return;
    const currentJson = JSON.stringify(appState);
    if (currentJson === lastSyncedJsonRef.current) return;

    const timer = window.setTimeout(() => {
      setCloudSyncStatus('syncing');
      syncStateDiffToCloud(
        firebaseUser,
        appState,
        lastSyncedStateRef.current,
        knownDocsRef.current,
      )
        .then(() => {
          lastSyncedStateRef.current = appState;
          lastSyncedJsonRef.current = currentJson;
          setCloudSyncStatus('synced');
          setCloudLastSyncedLabel(formatSyncTime());
        })
        .catch((error) => {
          if (isQuotaExceededError(error)) {
            setCloudSyncStatus('error');
            showBanner(
              'Limite Diário Atingido',
              'Cota diária do Firestore excedida. Suas alterações continuam salvas localmente.',
              'info',
            );
            return;
          }
          setCloudSyncStatus('error');
          setFatalCloudError(() => {
            throw error;
          });
        });
    }, 550);

    return () => window.clearTimeout(timer);
  }, [appState, firebaseUser, cloudSessionReady, showBanner]);

  const handleGoogleSignIn = useCallback(async () => {
    setCloudAuthBusy(true);
    manualSignInRef.current = true;
    try {
      const result = await signInWithGoogleAccount();
      if (result.cancelled || result.errorMessage) {
        manualSignInRef.current = false;
      }
      if (result.errorMessage) {
        showBanner('Login Google', result.errorMessage, 'info');
      }
    } finally {
      setCloudAuthBusy(false);
    }
  }, [showBanner]);

  const handleEmailSignIn = useCallback(
    async (email: string, password: string) => {
      setCloudAuthBusy(true);
      manualSignInRef.current = true;
      try {
        const result = await signInWithEmailPassword(email, password);
        if (result.errorMessage) {
          manualSignInRef.current = false;
          showBanner('Entrar com E-mail', result.errorMessage, 'info');
          return;
        }
        if (result.needsEmailVerification) {
          manualSignInRef.current = false;
          setPendingVerificationEmail(result.email || email.trim());
          showBanner(
            'Confirme seu E-mail',
            'Abra o link de verificação enviado para o seu e-mail e toque em "Já confirmei meu e-mail".',
            'info',
          );
        }
      } finally {
        setCloudAuthBusy(false);
      }
    },
    [showBanner],
  );

  const handleEmailSignUp = useCallback(
    async (email: string, password: string, displayName?: string) => {
      setCloudAuthBusy(true);
      manualSignInRef.current = true;
      try {
        const preferredName = (displayName || appStateRef.current.profile.name || '').trim();
        const result = await signUpWithEmailPassword(email, password, preferredName);
        if (result.errorMessage) {
          manualSignInRef.current = false;
          showBanner('Criar Conta', result.errorMessage, 'info');
          return;
        }
        if (result.needsEmailVerification) {
          manualSignInRef.current = false;
          setPendingVerificationEmail(result.email || email.trim());
          showBanner(
            'Conta Criada!',
            'Enviamos um link de confirmação para o seu e-mail. Confirme e toque em "Já confirmei meu e-mail".',
            'water',
          );
        }
      } finally {
        setCloudAuthBusy(false);
      }
    },
    [showBanner],
  );

  const handleCheckEmailVerified = useCallback(async () => {
    setCloudAuthBusy(true);
    try {
      const res = await refreshAndCheckEmailVerified();
      if (res.verified && res.user) {
        manualSignInRef.current = true;
        setPendingVerificationEmail(null);
        setAuthSession((prev) => ({ user: res.user!, verified: true, nonce: prev.nonce + 1 }));
        return;
      }
      if (res.errorMessage) {
        showBanner('Verificação Pendente', res.errorMessage, 'info');
      }
    } finally {
      setCloudAuthBusy(false);
    }
  }, [showBanner]);

  const handleResendVerification = useCallback(async () => {
    setCloudAuthBusy(true);
    try {
      const res = await resendAccountVerificationEmail();
      if (res.sent) {
        showBanner(
          'E-mail Reenviado',
          'Confira sua caixa de entrada e também a pasta de Spam/Lixo Eletrônico.',
          'water',
        );
      } else if (res.errorMessage) {
        showBanner('Reenvio de E-mail', res.errorMessage, 'info');
      }
    } finally {
      setCloudAuthBusy(false);
    }
  }, [showBanner]);

  const handleSendPasswordReset = useCallback(
    async (email: string) => {
      setCloudAuthBusy(true);
      try {
        const res = await sendAccountPasswordReset(email);
        if (res.sent) {
          showBanner(
            'Link Enviado',
            'Enviamos um e-mail para redefinir sua senha. Confira sua caixa de entrada e Spam.',
            'water',
          );
        } else if (res.errorMessage) {
          showBanner('Esqueci minha senha', res.errorMessage, 'info');
        }
      } finally {
        setCloudAuthBusy(false);
      }
    },
    [showBanner],
  );

  const handleGoogleSignOut = useCallback(async () => {
    setCloudAuthBusy(true);
    try {
      await signOutGoogleAccount();
      setPendingVerificationEmail(null);
      showBanner(
        'Conta Desconectada',
        'Você saiu da conta na nuvem. Seus registros continuam salvos localmente neste dispositivo.',
        'info',
      );
    } catch {
      showBanner('Erro ao Sair', 'Não foi possível desconectar da conta agora.', 'info');
    } finally {
      setCloudAuthBusy(false);
    }
  }, [showBanner]);

  const handleForceCloudSync = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    setCloudSyncStatus('syncing');
    try {
      const current = appStateRef.current;
      await syncStateDiffToCloud(
        firebaseUser,
        current,
        lastSyncedStateRef.current,
        knownDocsRef.current,
      );
      const syncTime = formatSyncTime();
      lastSyncedStateRef.current = current;
      lastSyncedJsonRef.current = JSON.stringify(current);
      setCloudSyncStatus('synced');
      setCloudLastSyncedLabel(syncTime);
      showBanner(
        'Sincronização Manual Concluída',
        `Seus dados foram salvos e atualizados na nuvem às ${syncTime}.`,
        'sync',
      );
      void sendSystemNotification(
        'NutriFlow · Nuvem Sincronizada',
        `Sincronização manual concluída com sucesso às ${syncTime}.`,
        false,
      );
      playNotificationTone('info');
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setCloudSyncStatus('error');
        showBanner(
          'Limite Diário Atingido',
          'Cota diária gratuita do Firestore excedida. Tente novamente amanhã.',
          'info',
        );
        return;
      }
      setCloudSyncStatus('error');
      setFatalCloudError(() => {
        throw error;
      });
    }
  }, [firebaseUser, showBanner]);

  const cloudAccountInfo: CloudAccountInfo | null = useMemo(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return null;
    return {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: firebaseUser.displayName || '',
      photoURL: firebaseUser.photoURL || '',
    };
  }, [firebaseUser]);

  const targets = useMemo(
    () => calculateNutritionTargets(appState.profile),
    [appState.profile],
  );

  const selectedDay = appState.days[appState.selectedDate] || {
    water: 0,
    foods: [],
    takenSupplements: [],
  };
  const todayWater = appState.days[getTodayISO()]?.water || 0;

  const fullCatalog = useMemo(() => {
    const merged: FoodCatalogItem[] = [...appState.customFoods];
    const seen = new Set(appState.customFoods.map((f) => normalizeSearchText(f.name)));
    FOOD_CATALOG.forEach((item) => {
      const key = normalizeSearchText(item.name);
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    });
    return merged;
  }, [appState.customFoods]);

  const achievements = useMemo(
    () => computeConsistencyAchievements(appState),
    [appState],
  );

  const loggedDatesSet = useMemo(() => {
    const set = new Set<string>();
    Object.entries(appState.days).forEach(([iso, day]) => {
      if ((day.foods?.length || 0) > 0 || (Number(day.water) || 0) > 0) {
        set.add(iso);
      }
    });
    return set;
  }, [appState.days]);

  const yesterdayDate = useMemo(
    () => getPreviousDateISO(appState.selectedDate),
    [appState.selectedDate],
  );
  const yesterdayFoods = appState.days[yesterdayDate]?.foods || [];

  const triggerWaterReminder = useCallback(
    (isTest = false) => {
      if (!isTest && !isWithinReminderWindow(new Date(), appState.reminder)) {
        return;
      }
      const remaining = Math.max(0, targets.waterTarget - todayWater);
      const title = isTest ? 'Teste de Lembrete · NutriFlow' : 'Hora de beber água!';
      const msg =
        remaining > 0
          ? `Faltam ${remaining} ml para sua meta de ${targets.waterTarget} ml hoje.`
          : `Parabéns! Você já atingiu sua meta de ${targets.waterTarget} ml de água hoje.`;

      showBanner(title, msg, 'water');
      sendSystemNotification(title, msg, true);
      playNotificationTone('water');
    },
    [targets.waterTarget, todayWater, appState.reminder, showBanner],
  );

  // Botão +200 ml direto na notificação Android
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    registerWaterNotificationActionListener(() => {
      const todayKey = getTodayISO();
      setAppState((prev) => {
        const current = prev.days[todayKey] || { water: 0, foods: [] };
        return {
          ...prev,
          days: {
            ...prev.days,
            [todayKey]: {
              ...current,
              water: Math.max(0, (Number(current.water) || 0) + 200),
            },
          },
        };
      });
      playNotificationTone('water');
      showBanner('Hidratação Atualizada', '+200 ml registrados pela notificação!', 'water');
    }).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [showBanner]);

  const executeShortcutAction = useCallback(
    (action: string | null) => {
      if (!action) return;
      const clean = action.trim().toLowerCase();
      if (clean === 'water200') {
        const todayKey = getTodayISO();
        setAppState((prev) => {
          const current = prev.days[todayKey] || { water: 0, foods: [], takenSupplements: [] };
          return {
            ...prev,
            selectedDate: todayKey,
            days: {
              ...prev.days,
              [todayKey]: {
                ...current,
                water: Math.max(0, (Number(current.water) || 0) + 200),
              },
            },
          };
        });
        setActiveTab('dashboard');
        playNotificationTone('water');
        showBanner('+200 ml pelo Atalho', 'Hidratação de hoje atualizada com +200 ml.', 'water');
        return;
      }
      if (clean === 'barcode' || clean === 'workout' || clean === 'fasting') {
        setActiveTab('dashboard');
        setPendingShortcutAction({ type: clean, nonce: Date.now() });
      }
    },
    [showBanner],
  );

  // Atalhos rápidos via URL (?shortcut=...) e Deep Link Android (nutriflow://shortcut?action=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const webShortcut = params.get('shortcut');
    if (webShortcut) {
      executeShortcutAction(webShortcut);
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (!isRunningInCapacitorNative()) return;

    const handleDeepLinkUrl = (urlStr?: string) => {
      if (!urlStr) return;
      try {
        const parsed = new URL(urlStr);
        const actionParam = parsed.searchParams.get('action') || parsed.searchParams.get('shortcut');
        if (actionParam) {
          executeShortcutAction(actionParam);
        }
      } catch {
        // Ignore malformed deep-link URLs
      }
    };

    CapApp.getLaunchUrl()
      .then((res) => handleDeepLinkUrl(res?.url))
      .catch(() => {});

    const listenerPromise = CapApp.addListener('appUrlOpen', (event) => {
      handleDeepLinkUrl(event.url);
    });

    return () => {
      listenerPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [executeShortcutAction]);

  // Botão "Voltar" nativo do Android
  useEffect(() => {
    if (!isRunningInCapacitorNative()) return;
    const listenerPromise = CapApp.addListener('backButton', () => {
      if (confirmState.open) {
        setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }));
        return;
      }
      if (hasDashboardModalOpen) {
        setCloseModalsSignal((n) => n + 1);
        return;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        CapApp.exitApp().catch(() => {});
      } else {
        lastBackPressRef.current = now;
        showBanner('Sair do NutriFlow', 'Toque novamente em Voltar para fechar o aplicativo.', 'info');
      }
    });

    return () => {
      listenerPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [
    confirmState.open,
    hasDashboardModalOpen,
    activeTab,
    showBanner,
  ]);

  useEffect(() => {
    scheduleCapacitorWaterReminders(
      appState.reminder,
      appState.profile,
      todayWater,
    );

    if (!appState.reminder.enabled) return;

    const mins = Math.max(1, Number(appState.reminder.intervalMinutes) || 60);
    const id = window.setInterval(() => {
      triggerWaterReminder(false);
    }, mins * 60 * 1000);

    return () => window.clearInterval(id);
  }, [
    appState.reminder,
    appState.profile,
    todayWater,
    triggerWaterReminder,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && appState.reminder.enabled) {
        scheduleCapacitorWaterReminders(
          appState.reminder,
          appState.profile,
          todayWater,
        );
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [appState.reminder, appState.profile, todayWater]);

  const handleChangeDate = (date: string) => {
    const nextDate = date || getTodayISO();
    setAppState((prev) => ({
      ...prev,
      selectedDate: nextDate,
      days: prev.days[nextDate]
        ? prev.days
        : { ...prev.days, [nextDate]: { water: 0, foods: [], takenSupplements: [] } },
    }));
  };

  const handleAddWater = (ml: number) => {
    const amount = Math.round(Number(ml) || 0);
    if (amount <= 0) return;
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [], takenSupplements: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            water: Math.max(0, (Number(current.water) || 0) + amount),
          },
        },
      };
    });
    playNotificationTone('water');
  };

  const handleResetWater = () => {
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [], takenSupplements: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: { ...current, water: 0 },
        },
      };
    });
  };

  const handleUpdateWaterPresets = (nextPresets: WaterPreset[]) => {
    setAppState((prev) => ({
      ...prev,
      waterPresets: nextPresets,
    }));
    showBanner('Botões de Água Atualizados', 'Seus atalhos rápidos de hidratação foram salvos.', 'water');
  };

  const handleAddSupplement = (item: Omit<SupplementItem, 'id'>) => {
    const cleanName = item.name.trim();
    if (!cleanName) return;
    const newItem: SupplementItem = {
      ...item,
      name: cleanName,
      dose: item.dose.trim() || '1 dose',
      id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    };
    setAppState((prev) => ({
      ...prev,
      supplements: [...prev.supplements, newItem],
    }));
    showBanner('Suplemento Adicionado', `"${newItem.name}" adicionado ao seu checklist diário.`, 'info');
  };

  const handleRemoveSupplement = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      supplements: prev.supplements.filter((s) => s.id !== id),
    }));
  };

  const handleToggleSupplementTaken = (id: string) => {
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [], takenSupplements: [] };
      const existing = current.takenSupplements || [];
      const exists = existing.includes(id);
      const nextTaken = exists ? existing.filter((x) => x !== id) : [...existing, id];
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            takenSupplements: nextTaken,
          },
        },
      };
    });
  };

  const handleQuickSelectFoodForToday = (foodId: string, qty: number) => {
    setPendingFoodSelection({ foodId, qty, nonce: Date.now() });
    setActiveTab('dashboard');
  };

  const handlePendingFoodSelectionConsumed = useCallback(() => {
    setPendingFoodSelection(null);
  }, []);

  const handleToggleReminder = (enabled: boolean) => {
    if (enabled && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    setAppState((prev) => ({
      ...prev,
      reminder: { ...prev.reminder, enabled },
    }));
  };

  const handleChangeReminderInterval = (minutes: number) => {
    setAppState((prev) => ({
      ...prev,
      reminder: { ...prev.reminder, intervalMinutes: minutes || 60 },
    }));
  };

  const handleUpdateQuietHours = (
    quietHoursEnabled: boolean,
    startHour: number,
    endHour: number,
  ) => {
    setAppState((prev) => ({
      ...prev,
      reminder: {
        ...prev.reminder,
        quietHoursEnabled,
        startHour,
        endHour,
      },
    }));
  };

  const handleRequestPushPermission = async () => {
    const capGranted = await ensureCapacitorNotificationPermission();
    if (capGranted) {
      showBanner('Notificações Nativas Ativas', 'Permissão de notificação do Android concedida para o APK NutriFlow.', 'water');
      return;
    }
    if (!('Notification' in window)) {
      showBanner(
        'Notificações do Dispositivo',
        'Este navegador/webview não expõe notificações nativas, mas os alertas visuais e sonoros dentro do app estão ativos.',
        'info',
      );
      return;
    }
    if (Notification.permission === 'granted') {
      await sendSystemNotification('NutriFlow Ativo', 'As notificações do sistema já estão liberadas para seus lembretes.');
      showBanner('Push Ativo', 'As notificações do sistema já estão liberadas.', 'water');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await sendSystemNotification('Notificações Ativadas!', 'Você receberá avisos para beber água e acompanhar suas metas.');
      showBanner('Notificações Ativadas', 'Avisos de hidratação liberados neste dispositivo.', 'water');
    } else {
      showBanner(
        'Permissão Pendente',
        'Se o Android bloquear notificações do app, você ainda verá os alertas visuais na tela e ouvirá o som de aviso.',
        'info',
      );
    }
  };

  const handleSaveSearchedFood = (item: FoodCatalogItem): string => {
    const cleanName = item.name.trim();
    const targetNorm = normalizeSearchText(cleanName);
    const existingCatalog = FOOD_CATALOG.find(
      (f) => normalizeSearchText(f.name) === targetNorm,
    );
    if (existingCatalog) {
      return existingCatalog.id;
    }

    const existingCustom = appState.customFoods.find(
      (f) => normalizeSearchText(f.name) === targetNorm,
    );
    if (existingCustom) {
      if (existingCustom.unit !== item.unit) {
        setAppState((prev) => ({
          ...prev,
          customFoods: prev.customFoods.map((f) =>
            f.id === existingCustom.id
              ? { ...f, unit: item.unit, quick: item.quick, step: item.step }
              : f,
          ),
        }));
      }
      return existingCustom.id;
    }

    const newItem: FoodCatalogItem = {
      ...item,
      name: cleanName,
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    };
    setAppState((prev) => {
      const alreadyInPrev = prev.customFoods.find(
        (f) => normalizeSearchText(f.name) === targetNorm,
      );
      if (alreadyInPrev) return prev;
      return {
        ...prev,
        customFoods: [newItem, ...prev.customFoods],
      };
    });
    return newItem.id;
  };

  const handleUpdateCustomFood = (updated: FoodCatalogItem) => {
    setAppState((prev) => ({
      ...prev,
      customFoods: prev.customFoods.map((f) => (f.id === updated.id ? updated : f)),
    }));
    showBanner('Alimento Atualizado', `"${updated.name}" foi atualizado na sua lista.`, 'info');
  };

  const handleDeleteCustomFood = (foodId: string) => {
    setAppState((prev) => ({
      ...prev,
      customFoods: prev.customFoods.filter((f) => f.id !== foodId),
    }));
  };

  const handleAddFood = (item: LoggedFoodItem) => {
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: [...current.foods, item],
          },
        },
      };
    });
  };

  const handleAddMultipleFoods = (items: LoggedFoodItem[]) => {
    if (items.length === 0) return;
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: [...current.foods, ...items],
          },
        },
      };
    });
    showBanner(
      'Itens Adicionados',
      `${items.length} ${items.length === 1 ? 'item adicionado' : 'itens adicionados'} em ${formatDateBR(appState.selectedDate)}.`,
      'water',
    );
  };

  const handleUpdateLoggedFood = (updated: LoggedFoodItem) => {
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: current.foods.map((f) => (f.id === updated.id ? updated : f)),
          },
        },
      };
    });
    showBanner('Item Atualizado', `"${updated.name}" foi atualizado.`, 'info');
  };

  const handleRemoveFood = (foodId: string) => {
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: current.foods.filter((f) => f.id !== foodId),
          },
        },
      };
    });
  };

  const handleCopyFromYesterday = () => {
    if (yesterdayFoods.length === 0) {
      showBanner(
        'Ontem sem registros',
        `Não há alimentos salvos em ${formatDateBR(yesterdayDate)} para copiar.`,
        'info',
      );
      return;
    }

    const copiedItems: LoggedFoodItem[] = yesterdayFoods.map((item, idx) => ({
      ...item,
      id: `food_copy_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    }));

    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: [...current.foods, ...copiedItems],
          },
        },
      };
    });
    showBanner(
      'Refeições Copiadas',
      `${copiedItems.length} ${copiedItems.length === 1 ? 'item copiado' : 'itens copiados'} de ${formatDateBR(yesterdayDate)}.`,
      'water',
    );
  };

  const handleCopyMealFromDate = (
    sourceDate: string,
    sourceMeal: MealCategory,
    targetMeal: MealCategory,
  ) => {
    const sourceFoods = (appState.days[sourceDate]?.foods || []).filter(
      (f) => f.meal === sourceMeal,
    );
    if (sourceFoods.length === 0) {
      showBanner(
        'Refeição vazia',
        `Não há itens em ${sourceMeal} no dia ${formatDateBR(sourceDate)}.`,
        'info',
      );
      return;
    }

    const copiedItems: LoggedFoodItem[] = sourceFoods.map((item, idx) => ({
      ...item,
      meal: targetMeal,
      id: `food_copy_meal_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    }));

    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: [...current.foods, ...copiedItems],
          },
        },
      };
    });

    showBanner(
      'Refeição Copiada',
      `${sourceMeal} (${copiedItems.length} ${copiedItems.length === 1 ? 'item' : 'itens'}) de ${formatDateBR(sourceDate)} copiada para ${targetMeal}.`,
      'water',
    );
  };

  const handleSaveFavoriteMeal = (
    name: string,
    defaultMeal: MealCategory,
    items: LoggedFoodItem[],
  ) => {
    if (items.length === 0) return;
    const newFav: FavoriteMeal = {
      id: `fav_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name,
      defaultMeal,
      items: items.map(({ name: itemName, quantity, unit, calories, protein, carbs, fat }) => ({
        name: itemName,
        quantity,
        unit,
        calories,
        protein,
        carbs,
        fat,
      })),
    };
    setAppState((prev) => ({
      ...prev,
      favoriteMeals: [newFav, ...prev.favoriteMeals],
    }));
    showBanner('Favorito Salvo', `"${name}" salvo em Refeições Favoritas.`, 'water');
  };

  const handleApplyFavoriteMeal = (fav: FavoriteMeal, targetMeal: MealCategory) => {
    const newItems: LoggedFoodItem[] = fav.items.map((item, idx) => ({
      ...item,
      id: `food_fav_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      meal: targetMeal,
    }));
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: [...current.foods, ...newItems],
          },
        },
      };
    });
    showBanner('Favorito Lançado', `"${fav.name}" adicionado em ${targetMeal}.`, 'water');
  };

  const handleDeleteFavoriteMeal = (favId: string) => {
    setAppState((prev) => ({
      ...prev,
      favoriteMeals: prev.favoriteMeals.filter((f) => f.id !== favId),
    }));
  };

  const handleRequestClearTodayFoods = () => {
    setConfirmState({
      open: true,
      title: 'Limpar refeições do dia',
      message: `Deseja remover todos os alimentos registrados em ${formatDateBR(appState.selectedDate)}?`,
      onConfirm: () => {
        setAppState((prev) => {
          const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
          return {
            ...prev,
            days: {
              ...prev.days,
              [prev.selectedDate]: { ...current, foods: [] },
            },
          };
        });
      },
    });
  };

  const handleAddWeightLog = (log: WeightLog) => {
    const oldWeight = Number(appState.profile.weight) || log.weight;
    const oldTargets = calculateNutritionTargets(appState.profile);
    const simulatedNextProfile: UserProfile = {
      ...appState.profile,
      weight: log.weight,
    };
    const nextTargets = calculateNutritionTargets(simulatedNextProfile);
    simulatedNextProfile.waterTarget = nextTargets.recommendedWater;

    setAppState((prev) => {
      const nextLogs = [...prev.weightLogs, log].sort((a, b) => a.date.localeCompare(b.date));
      const nextProfile: UserProfile = {
        ...prev.profile,
        weight: log.weight,
        waterTarget: nextTargets.recommendedWater,
      };
      return {
        ...prev,
        profile: nextProfile,
        weightLogs: nextLogs,
      };
    });

    const wDelta = Math.round((log.weight - oldWeight) * 10) / 10;
    const kcalDelta = nextTargets.targetCalories - oldTargets.targetCalories;
    const protDelta = nextTargets.proteinGrams - oldTargets.proteinGrams;
    const waterDelta = nextTargets.recommendedWater - oldTargets.waterTarget;

    const fmtSigned = (v: number, unit: string) =>
      v > 0 ? `+${v}${unit}` : `${v}${unit}`;

    if (kcalDelta !== 0 || waterDelta !== 0 || protDelta !== 0) {
      const wLabel = wDelta !== 0 ? ` (${wDelta > 0 ? `+${wDelta.toFixed(1)}` : wDelta.toFixed(1)} kg)` : '';
      showBanner(
        'Metabolismo Recalculado',
        `Novo peso: ${log.weight.toFixed(1)} kg${wLabel} · Meta ajustada: ${fmtSigned(kcalDelta, ' kcal')}, ${fmtSigned(protDelta, 'g')} prot. e ${fmtSigned(waterDelta, ' ml')} água.`,
        'water',
      );
    } else {
      showBanner(
        'Peso Registrado',
        `Peso atualizado para ${log.weight.toFixed(1)} kg · Meta mantida em ${nextTargets.targetCalories} kcal e ${nextTargets.recommendedWater} ml de água.`,
        'water',
      );
    }
  };

  const handleDeleteWeightLog = (index: number) => {
    setAppState((prev) => {
      if (prev.weightLogs.length <= 1) return prev;
      const nextLogs = prev.weightLogs.filter((_, i) => i !== index);
      const latest = nextLogs[nextLogs.length - 1];
      return {
        ...prev,
        profile: latest ? { ...prev.profile, weight: latest.weight } : prev.profile,
        weightLogs: nextLogs,
      };
    });
  };

  const handleAddBodyMeasurement = (entry: BodyMeasurementLog) => {
    setAppState((prev) => ({
      ...prev,
      bodyMeasurements: [...prev.bodyMeasurements, entry].sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
    }));
    showBanner('Medidas Salvas', `Registro de ${formatDateBR(entry.date)} salvo com sucesso.`, 'water');
  };

  const handleDeleteBodyMeasurement = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      bodyMeasurements: prev.bodyMeasurements.filter((m) => m.id !== id),
    }));
  };

  const handleGenerateAutoShoppingList = () => {
    setAppState((prev) => ({
      ...prev,
      shoppingList: generateAutoShoppingList(
        prev.days,
        prev.favoriteMeals,
        prev.shoppingList,
        prev.weeklyPlan,
        false,
      ),
    }));
    showBanner('Lista Atualizada', 'Itens gerados com base nas suas últimas 2 semanas, cardápio e favoritos.', 'water');
  };

  const handleToggleShoppingItem = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    }));
  };

  const handleAddManualShoppingItem = (
    name: string,
    quantityHint: string,
    category: ShoppingCategory,
  ) => {
    const cleanName = name.trim().slice(0, 100);
    if (!cleanName) return;
    const newItem: ShoppingListItem = {
      id: `shop_man_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      quantityHint: quantityHint.trim().slice(0, 40),
      category,
      checked: false,
      source: 'manual',
    };
    setAppState((prev) => ({
      ...prev,
      shoppingList: [newItem, ...prev.shoppingList],
    }));
  };

  const handleDeleteShoppingItem = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.filter((item) => item.id !== id),
    }));
  };

  const handleClearCheckedShoppingItems = () => {
    setAppState((prev) => ({
      ...prev,
      shoppingList: prev.shoppingList.filter((item) => !item.checked),
    }));
  };

  const handlePendingShortcutConsumed = useCallback(() => {
    setPendingShortcutAction(null);
  }, []);

  const handleToggleWorkoutCalorieCredit = (enabled: boolean) => {
    setAppState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        workoutCalorieCredit: enabled,
      },
    }));
    showBanner(
      enabled ? 'Crédito de Treino Ativado' : 'Crédito de Treino Desligado',
      enabled
        ? 'As calorias gastas nos treinos agora somam à sua meta calórica do dia.'
        : 'Sua meta calórica diária agora ignora as calorias gastas nos treinos.',
      'info',
    );
  };

  const handleAddWorkout = (entry: Omit<WorkoutLog, 'id'>) => {
    const newWorkout: WorkoutLog = {
      ...entry,
      id: `wk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            workouts: [...(current.workouts || []), newWorkout],
          },
        },
      };
    });
    showBanner(
      'Treino Registrado',
      `${entry.name} (${entry.durationMin} min · -${entry.caloriesBurned} kcal) salvo.`,
      'water',
    );
  };

  const handleRemoveWorkout = (id: string) => {
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            workouts: (current.workouts || []).filter((w) => w.id !== id),
          },
        },
      };
    });
  };

  const handleStartFast = (protocolHours: number) => {
    const startedAt = Date.now();
    const safeHours = Math.max(8, Math.min(36, Math.round(protocolHours)));
    setAppState((prev) => ({
      ...prev,
      fasting: {
        ...prev.fasting,
        isFasting: true,
        startedAt,
        protocolHours: safeHours,
      },
    }));
    void scheduleFastingEndNotification(startedAt + safeHours * 3600 * 1000, safeHours);
    showBanner(
      `Jejum ${safeHours}:${24 - safeHours} Iniciado`,
      'Cronômetro iniciado! Você receberá um aviso ao concluir a meta.',
      'water',
    );
  };

  const handleStopFast = () => {
    setAppState((prev) => {
      const elapsedMins =
        prev.fasting.isFasting && prev.fasting.startedAt > 0
          ? Math.max(1, Math.round((Date.now() - prev.fasting.startedAt) / 60000))
          : prev.fasting.lastCompletedMinutes;
      return {
        ...prev,
        fasting: {
          ...prev.fasting,
          isFasting: false,
          startedAt: 0,
          lastCompletedMinutes: elapsedMins,
        },
      };
    });
    void cancelFastingNotification();
    showBanner('Jejum Encerrado', 'Ciclo de jejum finalizado e registrado.', 'info');
  };

  const handleChangeFastProtocol = (protocolHours: number) => {
    const safeHours = Math.max(8, Math.min(36, Math.round(protocolHours)));
    const cur = appStateRef.current.fasting;
    setAppState((prev) => ({
      ...prev,
      fasting: {
        ...prev.fasting,
        protocolHours: safeHours,
      },
    }));
    if (cur.isFasting && cur.startedAt > 0) {
      void scheduleFastingEndNotification(cur.startedAt + safeHours * 3600 * 1000, safeHours);
    }
  };

  const handleUpdateFastStartTime = (startedAtMs: number) => {
    const safeHours = appStateRef.current.fasting.protocolHours;
    setAppState((prev) => ({
      ...prev,
      fasting: {
        ...prev.fasting,
        startedAt: startedAtMs,
      },
    }));
    if (appStateRef.current.fasting.isFasting) {
      void scheduleFastingEndNotification(startedAtMs + safeHours * 3600 * 1000, safeHours);
    }
  };

  const handleAddWeeklyItem = (item: Omit<WeeklyPlanItem, 'id'>) => {
    const newItem: WeeklyPlanItem = {
      ...item,
      id: `wp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setAppState((prev) => ({
      ...prev,
      weeklyPlan: [...prev.weeklyPlan, newItem],
    }));
  };

  const handleRemoveWeeklyItem = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      weeklyPlan: prev.weeklyPlan.filter((i) => i.id !== id),
    }));
  };

  const handleCopyDayFoodsToWeekday = (dayOfWeek: WeekdayIndex, foods: LoggedFoodItem[]) => {
    if (foods.length === 0) return;
    const copies: WeeklyPlanItem[] = foods.map((f, idx) => ({
      id: `wp_cp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      dayOfWeek,
      meal: f.meal,
      name: f.name,
      quantity: f.quantity,
      unit: f.unit,
      calories: f.calories,
      protein: f.protein,
      carbs: f.carbs,
      fat: f.fat,
    }));
    setAppState((prev) => ({
      ...prev,
      weeklyPlan: [...prev.weeklyPlan, ...copies],
    }));
    showBanner(
      'Cardápio Atualizado',
      `${copies.length} ${copies.length === 1 ? 'item copiado' : 'itens copiados'} para o cardápio semanal.`,
      'water',
    );
  };

  const handleApplyWeekdayToSelectedDate = (dayOfWeek: WeekdayIndex) => {
    const items = appState.weeklyPlan.filter((i) => i.dayOfWeek === dayOfWeek);
    if (items.length === 0) return;
    const logged: LoggedFoodItem[] = items.map((item, idx) => ({
      id: `food_wp_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      meal: item.meal,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
    }));
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: {
            ...current,
            foods: [...current.foods, ...logged],
          },
        },
      };
    });
    showBanner(
      'Cardápio Lançado',
      `${logged.length} ${logged.length === 1 ? 'alimento lançado' : 'alimentos lançados'} em ${formatDateBR(appState.selectedDate)}.`,
      'water',
    );
  };

  const handleGenerateShoppingFromPlan = () => {
    setAppState((prev) => ({
      ...prev,
      shoppingList: generateAutoShoppingList(
        prev.days,
        prev.favoriteMeals,
        prev.shoppingList,
        prev.weeklyPlan,
        true,
      ),
    }));
    showBanner(
      'Lista de Compras Pronta',
      'Lista de supermercado gerada diretamente a partir do seu Cardápio da Semana.',
      'water',
    );
  };

  const handleSaveProfile = (nextProfile: UserProfile) => {
    setAppState((prev) => ({
      ...prev,
      profile: nextProfile,
    }));
    showBanner('Perfil Salvo', 'Suas metas de calorias, macronutrientes e água foram atualizadas.', 'water');
  };

  const handleUpdateTargetWeight = (nextTarget?: number) => {
    setAppState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        targetWeight: nextTarget,
      },
    }));
    showBanner(
      nextTarget ? 'Meta de Peso Salva' : 'Meta de Peso Removida',
      nextTarget
        ? `Peso desejado definido em ${nextTarget.toFixed(1)} kg.`
        : 'A linha de meta foi removida do gráfico de peso.',
      'water',
    );
  };

  const handleCompleteOnboarding = (initialProfile: UserProfile) => {
    const today = getTodayISO();
    setAppState((prev) => ({
      ...prev,
      onboardingCompleted: true,
      profile: initialProfile,
      weightLogs: [{ date: today, weight: initialProfile.weight, note: 'Peso inicial' }],
    }));
    setActiveTab('dashboard');
    showBanner(
      `Bem-vindo, ${initialProfile.name}!`,
      'Suas metas diárias de calorias, macros e água foram configuradas.',
      'water',
    );
  };

  const handleExportBackup = async (mode: ExportActionMode) => {
    try {
      await exportBackupJson(
        appState,
        (title, message) => showBanner(title, message, 'water'),
        mode,
      );
    } catch {
      showBanner('Erro no Backup', 'Não foi possível gerar o arquivo de backup JSON.', 'info');
    }
  };

  const handleImportBackupJson = (rawJson: string) => {
    try {
      const restored = parseBackupAppState(rawJson);
      setConfirmState({
        open: true,
        title: 'Restaurar Backup (.JSON)',
        message: `Deseja restaurar os dados de "${restored.profile.name || 'Usuário'}"? Os dados atuais neste aparelho serão substituídos pelos do arquivo.`,
        onConfirm: () => {
          setAppState(restored);
          setActiveTab('dashboard');
          showBanner('Backup Restaurado', 'Seu perfil, histórico de refeições, água e pesos foram restaurados.', 'water');
        },
      });
    } catch {
      showBanner(
        'Arquivo Inválido',
        'O arquivo selecionado não é um backup válido do NutriFlow (.json).',
        'info',
      );
    }
  };

  const handleRequestResetAll = () => {
    setConfirmState({
      open: true,
      title: 'Resetar todos os dados',
      message: 'Isso apagará seu histórico de refeições, água, pesagens e configurações salvas neste dispositivo. Deseja continuar?',
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        void clearAllProgressPhotos();
        void cancelFastingNotification();
        const fresh = getDefaultState();
        setAppState(fresh);
      },
    });
  };

  if (!appState.onboardingCompleted) {
    return (
      <>
        {splashPhase !== 'hidden' && <SplashScreen fadingOut={splashPhase === 'fading'} />}
        <AlertBanner
          alert={alert}
          onQuickAddWater={() => dismissBanner()}
          onDismiss={dismissBanner}
        />
        <OnboardingScreen
          onComplete={handleCompleteOnboarding}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onCheckEmailVerified={handleCheckEmailVerified}
          onResendVerification={handleResendVerification}
          onSendPasswordReset={handleSendPasswordReset}
          onSignOutPending={handleGoogleSignOut}
          pendingVerificationEmail={pendingVerificationEmail}
          googleSigningIn={cloudAuthBusy}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24 md:pb-10">
      {splashPhase !== 'hidden' && <SplashScreen fadingOut={splashPhase === 'fading'} />}
      <AlertBanner
        alert={alert}
        onQuickAddWater={(ml) => {
          handleAddWater(ml);
          dismissBanner();
        }}
        onDismiss={dismissBanner}
      />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedDate={appState.selectedDate}
        onChangeDate={handleChangeDate}
        markedDates={loggedDatesSet}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6">
        {activeTab === 'dashboard' && (
          <DashboardTab
            selectedDate={appState.selectedDate}
            dayData={selectedDay}
            days={appState.days}
            yesterdayFoodsCount={yesterdayFoods.length}
            targets={targets}
            userWeightKg={appState.profile.weight}
            reminder={appState.reminder}
            customFoods={appState.customFoods}
            favoriteMeals={appState.favoriteMeals}
            waterPresets={appState.waterPresets}
            supplements={appState.supplements}
            fasting={appState.fasting}
            workoutCalorieCredit={Boolean(appState.profile.workoutCalorieCredit)}
            weeklyPlan={appState.weeklyPlan}
            pendingFoodSelection={pendingFoodSelection}
            onPendingFoodSelectionConsumed={handlePendingFoodSelectionConsumed}
            pendingShortcutAction={pendingShortcutAction}
            onPendingShortcutConsumed={handlePendingShortcutConsumed}
            closeModalsSignal={closeModalsSignal}
            onHasOpenModalChange={setHasDashboardModalOpen}
            onSaveSearchedFood={handleSaveSearchedFood}
            onUpdateCustomFood={handleUpdateCustomFood}
            onDeleteCustomFood={handleDeleteCustomFood}
            onAddWater={handleAddWater}
            onResetWater={handleResetWater}
            onUpdateWaterPresets={handleUpdateWaterPresets}
            onAddSupplement={handleAddSupplement}
            onRemoveSupplement={handleRemoveSupplement}
            onToggleSupplementTaken={handleToggleSupplementTaken}
            onToggleReminder={handleToggleReminder}
            onChangeReminderInterval={handleChangeReminderInterval}
            onUpdateQuietHours={handleUpdateQuietHours}
            onRequestPushPermission={handleRequestPushPermission}
            onTestReminder={() => triggerWaterReminder(true)}
            onAddFood={handleAddFood}
            onAddMultipleFoods={handleAddMultipleFoods}
            onUpdateLoggedFood={handleUpdateLoggedFood}
            onRemoveFood={handleRemoveFood}
            onRequestClearTodayFoods={handleRequestClearTodayFoods}
            onCopyFromYesterday={handleCopyFromYesterday}
            onCopyMealFromDate={handleCopyMealFromDate}
            onSaveFavoriteMeal={handleSaveFavoriteMeal}
            onApplyFavoriteMeal={handleApplyFavoriteMeal}
            onDeleteFavoriteMeal={handleDeleteFavoriteMeal}
            shoppingList={appState.shoppingList}
            onGenerateAutoShoppingList={handleGenerateAutoShoppingList}
            onToggleShoppingItem={handleToggleShoppingItem}
            onAddManualShoppingItem={handleAddManualShoppingItem}
            onDeleteShoppingItem={handleDeleteShoppingItem}
            onClearCheckedShoppingItems={handleClearCheckedShoppingItems}
            onToggleWorkoutCalorieCredit={handleToggleWorkoutCalorieCredit}
            onAddWorkout={handleAddWorkout}
            onRemoveWorkout={handleRemoveWorkout}
            onStartFast={handleStartFast}
            onStopFast={handleStopFast}
            onChangeFastProtocol={handleChangeFastProtocol}
            onUpdateFastStartTime={handleUpdateFastStartTime}
            onAddWeeklyItem={handleAddWeeklyItem}
            onRemoveWeeklyItem={handleRemoveWeeklyItem}
            onCopyDayFoodsToWeekday={handleCopyDayFoodsToWeekday}
            onApplyWeekdayToSelectedDate={handleApplyWeekdayToSelectedDate}
            onGenerateShoppingFromPlan={handleGenerateShoppingFromPlan}
          />
        )}

        {activeTab === 'weight' && (
          <WeightTab
            weightLogs={appState.weightLogs}
            bodyMeasurements={appState.bodyMeasurements}
            days={appState.days}
            targets={targets}
            profile={appState.profile}
            supplements={appState.supplements}
            heightCm={appState.profile.height}
            targetWeight={appState.profile.targetWeight}
            onUpdateTargetWeight={handleUpdateTargetWeight}
            onAddWeightLog={handleAddWeightLog}
            onDeleteWeightLog={handleDeleteWeightLog}
            onAddBodyMeasurement={handleAddBodyMeasurement}
            onDeleteBodyMeasurement={handleDeleteBodyMeasurement}
            onOpenDay={(isoDate) => {
              handleChangeDate(isoDate);
              setActiveTab('dashboard');
            }}
            onFeedback={(title, message) => showBanner(title, message, 'water')}
          />
        )}

        {activeTab === 'guides' && (
          <GuidesTab
            profile={appState.profile}
            catalog={fullCatalog}
            onQuickSelectFoodForToday={handleQuickSelectFoodForToday}
          />
        )}

        {activeTab === 'bmi' && (
          <BmiReportTab
            profile={appState.profile}
            onFeedback={(title, message) => showBanner(title, message, 'info')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            profile={appState.profile}
            achievements={achievements}
            totalTrackedDays={Object.keys(appState.days).length}
            totalCustomFoods={appState.customFoods.length}
            totalFavoriteMeals={appState.favoriteMeals.length}
            cloudUser={cloudAccountInfo}
            pendingVerificationEmail={pendingVerificationEmail}
            cloudSyncStatus={cloudSyncStatus}
            cloudLastSyncedLabel={cloudLastSyncedLabel}
            cloudAuthBusy={cloudAuthBusy}
            onGoogleSignIn={handleGoogleSignIn}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onCheckEmailVerified={handleCheckEmailVerified}
            onResendVerification={handleResendVerification}
            onSendPasswordReset={handleSendPasswordReset}
            onGoogleSignOut={handleGoogleSignOut}
            onForceCloudSync={handleForceCloudSync}
            onSaveProfile={handleSaveProfile}
            onExportBackup={handleExportBackup}
            onImportBackupJson={handleImportBackupJson}
            onRequestResetAll={handleRequestResetAll}
          />
        )}
      </main>

      <MobileNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }))}
        onConfirm={() => {
          const fn = confirmState.onConfirm;
          setConfirmState((prev) => ({ ...prev, open: false, onConfirm: null }));
          fn?.();
        }}
      />
    </div>
  );
}
