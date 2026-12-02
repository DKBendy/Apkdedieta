import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertBanner } from './components/AlertBanner';
import { BmiReportTab } from './components/BmiReportTab';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardTab } from './components/DashboardTab';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { OnboardingScreen } from './components/OnboardingScreen';
import { ProfileTab } from './components/ProfileTab';
import { SplashScreen } from './components/SplashScreen';
import { WeightTab } from './components/WeightTab';
import type {
  AlertBannerState,
  AppState,
  LoggedFoodItem,
  TabKey,
  UserProfile,
  WeightLog,
} from './types/nutriflow';
import {
  calculateNutritionTargets,
  formatDateBR,
  getDefaultState,
  getTodayISO,
  loadAppState,
  normalizeSearchText,
  saveAppState,
  STORAGE_KEY,
} from './utils/calculations';
import { FOOD_CATALOG } from './data/foods';
import type { FoodCatalogItem } from './types/nutriflow';
import {
  ensureCapacitorNotificationPermission,
  playNotificationTone,
  scheduleCapacitorWaterReminders,
  sendSystemNotification,
} from './utils/notifications';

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

  const alertTimerRef = useRef<number | null>(null);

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

  const showBanner = useCallback((title: string, message: string, mode: 'water' | 'info' = 'water') => {
    setAlert({ visible: true, title, message, mode });
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
    }
    alertTimerRef.current = window.setTimeout(() => {
      setAlert((prev) => ({ ...prev, visible: false }));
    }, 8000);
  }, []);

  const dismissBanner = useCallback(() => {
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
    }
    setAlert((prev) => ({ ...prev, visible: false }));
  }, []);

  const targets = useMemo(
    () => calculateNutritionTargets(appState.profile),
    [appState.profile],
  );

  const selectedDay = appState.days[appState.selectedDate] || { water: 0, foods: [] };
  const todayWater = appState.days[getTodayISO()]?.water || 0;

  const triggerWaterReminder = useCallback(
    (isTest = false) => {
      const remaining = Math.max(0, targets.waterTarget - todayWater);
      const title = isTest ? 'Teste de Lembrete · NutriFlow' : 'Hora de beber água!';
      const msg =
        remaining > 0
          ? `Faltam ${remaining} ml para sua meta de ${targets.waterTarget} ml hoje.`
          : `Parabéns! Você já atingiu sua meta de ${targets.waterTarget} ml de água hoje.`;

      showBanner(title, msg, 'water');
      sendSystemNotification(title, msg);
      playNotificationTone('water');
    },
    [targets.waterTarget, todayWater, showBanner],
  );

  useEffect(() => {
    scheduleCapacitorWaterReminders(
      appState.reminder.enabled,
      appState.reminder.intervalMinutes,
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
    appState.reminder.enabled,
    appState.reminder.intervalMinutes,
    appState.profile,
    todayWater,
    triggerWaterReminder,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && appState.reminder.enabled) {
        scheduleCapacitorWaterReminders(
          true,
          appState.reminder.intervalMinutes,
          appState.profile,
          todayWater,
        );
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [appState.reminder.enabled, appState.reminder.intervalMinutes, appState.profile, todayWater]);

  const handleChangeDate = (date: string) => {
    const nextDate = date || getTodayISO();
    setAppState((prev) => ({
      ...prev,
      selectedDate: nextDate,
      days: prev.days[nextDate] ? prev.days : { ...prev.days, [nextDate]: { water: 0, foods: [] } },
    }));
  };

  const handleAddWater = (ml: number) => {
    const amount = Math.round(Number(ml) || 0);
    if (amount <= 0) return;
    setAppState((prev) => {
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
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
      const current = prev.days[prev.selectedDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [prev.selectedDate]: { ...current, water: 0 },
        },
      };
    });
  };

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
    const existing = [...appState.customFoods, ...FOOD_CATALOG].find(
      (f) => normalizeSearchText(f.name) === targetNorm,
    );
    if (existing) {
      return existing.id;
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
    setAppState((prev) => {
      const nextLogs = [...prev.weightLogs, log].sort((a, b) => a.date.localeCompare(b.date));
      const nextProfile: UserProfile = { ...prev.profile, weight: log.weight };
      const nextTargets = calculateNutritionTargets(nextProfile);
      nextProfile.waterTarget = nextTargets.recommendedWater;
      return {
        ...prev,
        profile: nextProfile,
        weightLogs: nextLogs,
      };
    });
    showBanner('Peso Registrado', 'Seu histórico de peso e suas metas diárias foram atualizados.', 'water');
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

  const handleSaveProfile = (nextProfile: UserProfile) => {
    setAppState((prev) => ({
      ...prev,
      profile: nextProfile,
    }));
    showBanner('Perfil Salvo', 'Suas metas de calorias, macronutrientes e água foram atualizadas.', 'water');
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

  const handleRequestResetAll = () => {
    setConfirmState({
      open: true,
      title: 'Resetar todos os dados',
      message: 'Isso apagará seu histórico de refeições, água, pesagens e configurações salvas neste dispositivo. Deseja continuar?',
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        const fresh = getDefaultState();
        setAppState(fresh);
      },
    });
  };

  if (!appState.onboardingCompleted) {
    return (
      <>
        {splashPhase !== 'hidden' && <SplashScreen fadingOut={splashPhase === 'fading'} />}
        <OnboardingScreen onComplete={handleCompleteOnboarding} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-10">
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
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        {activeTab === 'dashboard' && (
          <DashboardTab
            selectedDate={appState.selectedDate}
            dayData={selectedDay}
            targets={targets}
            reminder={appState.reminder}
            customFoods={appState.customFoods}
            onSaveSearchedFood={handleSaveSearchedFood}
            onAddWater={handleAddWater}
            onResetWater={handleResetWater}
            onToggleReminder={handleToggleReminder}
            onChangeReminderInterval={handleChangeReminderInterval}
            onRequestPushPermission={handleRequestPushPermission}
            onTestReminder={() => triggerWaterReminder(true)}
            onAddFood={handleAddFood}
            onRemoveFood={handleRemoveFood}
            onRequestClearTodayFoods={handleRequestClearTodayFoods}
          />
        )}

        {activeTab === 'bmi' && (
          <BmiReportTab
            profile={appState.profile}
            onFeedback={(title, message) => showBanner(title, message, 'info')}
          />
        )}

        {activeTab === 'weight' && (
          <WeightTab
            weightLogs={appState.weightLogs}
            days={appState.days}
            targets={targets}
            onAddWeightLog={handleAddWeightLog}
            onDeleteWeightLog={handleDeleteWeightLog}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            profile={appState.profile}
            onSaveProfile={handleSaveProfile}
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
