import { type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import type { User } from 'firebase/auth';
import { AlertBanner } from './components/AlertBanner';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardTab } from './components/DashboardTab';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { OnboardingScreen } from './components/OnboardingScreen';
import {
  ProfileTab,
  type CloudAccountInfo,
  type CloudSyncStatus,
} from './components/ProfileTab';
import { SplashScreen } from './components/SplashScreen';
import { WeightTab, type EvolutionAnchorSection } from './components/WeightTab';
import { isQuotaExceededError } from './firebase';
import {
  type CloudKnownDocs,
  type SyncMetaCommitCallbacks,
  createEmptyKnownDocs,
  deleteProgressPhotoFromCloud,
  formatFriendlyCloudError,
  initializeCloudSessionForUser,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  subscribeToAuthState,
  subscribeToCloudProgressPhotos,
  subscribeToCloudState,
  syncProgressPhotosWithCloud,
  syncStateDiffToCloud,
  uploadProgressPhotoToCloud,
} from './services/cloudSync';
import {
  type CollectionKey,
  DAY_FIELD_KEYS,
  SYNC_META_STORAGE_KEY,
  type SyncMetaState,
  USER_FIELD_KEYS,
  createEmptySyncMeta,
  getOrCreateDayMeta,
  hasAnyDirtyScope,
  loadSyncMeta,
  markFieldMetaConfirmedByWrite,
  markLocalMutationsInMeta,
  normalizeDayFieldValue,
  overlayDirtySyncMeta,
  reconcileCollectionFromCloud,
  reconcileDayFromCloud,
  reconcileUserDocFromCloud,
  saveSyncMeta,
} from './utils/syncMeta';
import type {
  AlertBannerState,
  AppState,
  BannerMode,
  BodyMeasurementLog,
  ExportActionMode,
  FavoriteMeal,
  FoodCatalogItem,
  LoggedFoodItem,
  MealCategory,
  ProgressPhotoEntry,
  SupplementItem,
  TabKey,
  UserProfile,
  WaterPreset,
  WeightLog,
  WorkoutLog,
} from './types/nutriflow';
import {
  calculateNutritionTargets,
  computeConsistencyAchievements,
  countWheyFoodDoses,
  expandSupplementChecklist,
  formatDateBR,
  getCheckedWheyDosesCount,
  getCurrentTimeHHMM,
  getDefaultState,
  getPreviousDateISO,
  getSupplementAutoWaterMl,
  getTodayISO,
  loadAppState,
  normalizeBottleSizeMl,
  normalizeParsedAppState,
  normalizeSearchText,
  parseBackupAppState,
  saveAppState,
  STORAGE_KEY,
  WHEY_DOSE_CALORIES,
  WHEY_DOSE_PROTEIN_G,
  WHEY_DOSE_WATER_ML,
} from './utils/calculations';
import { FOOD_CATALOG } from './data/foods';
import {
  downloadLatestAutoBackup,
  loadAutoBackupConfig,
  loadStoredAutoBackup,
  maybeRunWeeklyAutoBackup,
  saveAutoBackupConfig,
} from './utils/autoBackup';
import { exportBackupJson } from './utils/exportFiles';
import {
  ensureCapacitorNotificationPermission,
  isRunningInCapacitorNative,
  isWithinReminderWindow,
  playNotificationTone,
  registerWaterNotificationActionListener,
  scheduleCapacitorWaterReminders,
  sendSystemNotification,
} from './utils/notifications';
import { clearAllProgressPhotos } from './utils/progressPhotosDb';

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  onConfirm: (() => void) | null;
}

const SUPP_TIMES_STORAGE_KEY = 'nutriflow_supp_times_v1';

function loadSupplementTimesMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SUPP_TIMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.length <= 10) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveSupplementTimesMap(map: Record<string, string>): void {
  try {
    localStorage.setItem(SUPP_TIMES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors for optional local timestamps
  }
}

export default function App() {
  const [appState, setRawAppState] = useState<AppState>(() => loadAppState());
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
    mode: 'info',
  });

  const [pendingFoodSelection, setPendingFoodSelection] = useState<{
    foodId: string;
    qty: number;
    nonce: number;
  } | null>(null);
  const [pendingShortcutAction, setPendingShortcutAction] = useState<{
    type: 'workout';
    nonce: number;
  } | null>(null);
  const [hasDashboardModalOpen, setHasDashboardModalOpen] = useState(false);
  const [closeModalsSignal, setCloseModalsSignal] = useState(0);
  const [photosRefreshNonce, setPhotosRefreshNonce] = useState(0);
  const [autoBackupConfig, setAutoBackupConfig] = useState(() => loadAutoBackupConfig());
  const [suppTimesMap, setSuppTimesMap] = useState<Record<string, string>>(() =>
    loadSupplementTimesMap(),
  );
  const [waterUndoStackByDate, setWaterUndoStackByDate] = useState<Record<string, number[]>>({});
  const [evolucaoFocusSignal, setEvolucaoFocusSignal] = useState<{
    section: EvolutionAnchorSection;
    nonce: number;
  } | null>(null);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authSession, setAuthSession] = useState<{
    user: User | null;
    verified: boolean;
    nonce: number;
  }>({ user: null, verified: false, nonce: 0 });
  const [cloudSessionReady, setCloudSessionReady] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('local');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudLastSyncedLabel, setCloudLastSyncedLabel] = useState<string | undefined>(undefined);
  const [cloudAuthBusy, setCloudAuthBusy] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const alertTimerRef = useRef<number | null>(null);
  const undoCallbackRef = useRef<(() => void) | null>(null);
  const lastBackPressRef = useRef<number>(0);
  const [todayISO, setTodayISO] = useState<string>(() => getTodayISO());
  const todayISORef = useRef<string>(todayISO);
  const appStateRef = useRef(appState);
  const syncMetaRef = useRef<SyncMetaState>(loadSyncMeta());
  const knownDocsRef = useRef<CloudKnownDocs>(createEmptyKnownDocs());
  const lastSyncedStateRef = useRef<AppState | null>(null);
  const manualSignInRef = useRef(false);
  const lastSyncErrorToastAtRef = useRef<number>(0);
  const fastSyncRequestedRef = useRef(false);
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef(0);
  const isFlushingRef = useRef(false);
  const flushAgainRef = useRef(false);
  const hasUserNavigatedDateRef = useRef(false);
  const [localMutationNonce, setLocalMutationNonce] = useState(0);

  const setAppState = useCallback((updater: SetStateAction<AppState>) => {
    const prev = appStateRef.current;
    const next =
      typeof updater === 'function' ? (updater as (p: AppState) => AppState)(prev) : updater;
    if (next === prev) return;
    const { meta: nextMeta, changedCount, touchedSupplementsOrDay } = markLocalMutationsInMeta(
      syncMetaRef.current,
      prev,
      next,
    );
    saveAppState(next);
    if (changedCount > 0) {
      syncMetaRef.current = nextMeta;
      saveSyncMeta(nextMeta);
      retryAttemptRef.current = 0;
      if (touchedSupplementsOrDay) {
        fastSyncRequestedRef.current = true;
      }
      setLocalMutationNonce((n) => n + 1);
    }
    appStateRef.current = next;
    setRawAppState(next);
  }, []);

  const overlayDirtyLocalFields = useCallback(
    (incoming: AppState, currentLocal: AppState, meta: SyncMetaState): AppState => {
      const next: AppState = {
        ...incoming,
        days: { ...incoming.days },
      };
      for (const key of USER_FIELD_KEYS) {
        if (meta.user[key].dirty) {
          (next as unknown as Record<string, unknown>)[key] = currentLocal[key];
        }
      }
      for (const key of ['weightLogs', 'bodyMeasurements', 'customFoods', 'favoriteMeals', 'shoppingList', 'weeklyPlan'] as CollectionKey[]) {
        if (meta.collections[key].dirty) {
          (next as unknown as Record<string, unknown>)[key] = currentLocal[key];
        }
      }
      for (const [dateId, dayMeta] of Object.entries(meta.days)) {
        const localDay = currentLocal.days[dateId];
        if (!localDay) continue;
        const anyDirty = DAY_FIELD_KEYS.some((f) => dayMeta[f].dirty);
        if (!anyDirty) continue;
        const baseDay = next.days[dateId] || {
          water: 0,
          foods: [],
          takenSupplements: [],
          workouts: [],
        };
        const mergedDay = { ...baseDay };
        for (const field of DAY_FIELD_KEYS) {
          if (dayMeta[field].dirty) {
            const val = normalizeDayFieldValue(localDay, field);
            if (field === 'water') mergedDay.water = val as number;
            else if (field === 'foods') mergedDay.foods = val as AppState['days'][string]['foods'];
            else if (field === 'takenSupplements') mergedDay.takenSupplements = val as string[];
            else mergedDay.workouts = val as AppState['days'][string]['workouts'];
          }
        }
        next.days[dateId] = mergedDay;
      }
      return next;
    },
    [],
  );

  const createSyncCommitCallbacks = useCallback(
    (): SyncMetaCommitCallbacks => ({
      onCommitUserField: (field, writtenVersion, writtenDigest, previousServerMs) => {
        const updated = markFieldMetaConfirmedByWrite(
          syncMetaRef.current.user[field],
          writtenVersion,
          writtenDigest,
          previousServerMs,
        );
        syncMetaRef.current = {
          ...syncMetaRef.current,
          user: { ...syncMetaRef.current.user, [field]: updated },
        };
        saveSyncMeta(syncMetaRef.current);
      },
      onCommitDayField: (dateId, field, writtenVersion, writtenDigest, previousServerMs) => {
        const currentDayMeta = getOrCreateDayMeta(syncMetaRef.current, dateId);
        const updated = markFieldMetaConfirmedByWrite(
          currentDayMeta[field],
          writtenVersion,
          writtenDigest,
          previousServerMs,
        );
        syncMetaRef.current = {
          ...syncMetaRef.current,
          days: {
            ...syncMetaRef.current.days,
            [dateId]: { ...currentDayMeta, [field]: updated },
          },
        };
        saveSyncMeta(syncMetaRef.current);
      },
      onCommitCollection: (key, writtenVersion, writtenDigest, previousServerMs) => {
        const updated = markFieldMetaConfirmedByWrite(
          syncMetaRef.current.collections[key],
          writtenVersion,
          writtenDigest,
          previousServerMs,
        );
        syncMetaRef.current = {
          ...syncMetaRef.current,
          collections: { ...syncMetaRef.current.collections, [key]: updated },
        };
        saveSyncMeta(syncMetaRef.current);
      },
    }),
    [],
  );

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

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
    if (appState.onboardingCompleted) {
      const autoRes = maybeRunWeeklyAutoBackup(appState);
      if (autoRes.ran) {
        setAutoBackupConfig((prev) => ({ ...prev, lastSavedAt: autoRes.savedAt }));
      }
    }
  }, [appState]);

  const showBanner = useCallback(
    (
      title: string,
      message: string,
      mode: BannerMode = 'info',
      options?: { undoLabel?: string; onUndo?: () => void; durationMs?: number },
    ) => {
      const hasUndo = Boolean(options?.onUndo);
      undoCallbackRef.current = options?.onUndo ?? null;
      setAlert({
        visible: true,
        title,
        message,
        mode,
        undoLabel: hasUndo ? options?.undoLabel || 'Desfazer' : undefined,
      });
      if (alertTimerRef.current) {
        window.clearTimeout(alertTimerRef.current);
      }
      const timeoutMs =
        options?.durationMs ?? (hasUndo ? 6000 : mode === 'water' || mode === 'error' ? 7500 : 4000);
      alertTimerRef.current = window.setTimeout(() => {
        undoCallbackRef.current = null;
        setAlert((prev) => ({ ...prev, visible: false, undoLabel: undefined }));
      }, timeoutMs);
    },
    [],
  );

  const dismissBanner = useCallback(() => {
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
    }
    undoCallbackRef.current = null;
    setAlert((prev) => ({ ...prev, visible: false, undoLabel: undefined }));
  }, []);

  const handleBannerUndo = useCallback(() => {
    const cb = undoCallbackRef.current;
    if (!cb) return;
    undoCallbackRef.current = null;
    if (alertTimerRef.current) {
      window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = null;
    }
    cb();
    setAlert((prev) => ({ ...prev, visible: false, undoLabel: undefined }));
  }, []);

  const reportNonBlockingSyncError = useCallback(
    (message: string, forceBanner = false) => {
      setCloudSyncStatus('error');
      setCloudSyncError(message);
      if (typeof navigator !== 'undefined' && navigator.onLine === false && !forceBanner) {
        return;
      }
      const now = Date.now();
      if (forceBanner || now - lastSyncErrorToastAtRef.current > 30000) {
        lastSyncErrorToastAtRef.current = now;
        showBanner('Sincronização na Nuvem', message, 'error');
      }
    },
    [showBanner],
  );

  // Escuta alterações do Firebase Auth (Google)
  useEffect(() => {
    const unsubAuth = subscribeToAuthState((user) => {
      if (!user) {
        setAuthSession((prev) => ({ user: null, verified: false, nonce: prev.nonce + 1 }));
        return;
      }
      setAuthSession((prev) => ({
        user,
        verified: Boolean(user.emailVerified),
        nonce: prev.nonce + 1,
      }));
    });
    return () => unsubAuth();
  }, []);

  const flushPendingToCloud = useCallback(
    async (user: User, isManual = false) => {
      if (!user.emailVerified) return null;
      if (isFlushingRef.current) {
        flushAgainRef.current = true;
        return null;
      }
      isFlushingRef.current = true;
      clearRetryTimer();
      setCloudSyncStatus('syncing');

      const snapshotState = appStateRef.current;
      const snapshotMeta = syncMetaRef.current;
      const commitCallbacks = createSyncCommitCallbacks();

      try {
        const outcome = await syncStateDiffToCloud(
          user,
          snapshotState,
          lastSyncedStateRef.current,
          knownDocsRef.current,
          snapshotMeta,
          commitCallbacks,
        );

        const stillDirty = hasAnyDirtyScope(syncMetaRef.current);

        if (outcome.failedPaths.length === 0 && !outcome.quotaExceeded) {
          if (!stillDirty) {
            lastSyncedStateRef.current = snapshotState;
            retryAttemptRef.current = 0;
            setCloudSyncError(null);
            setCloudSyncStatus('synced');
            setCloudLastSyncedLabel(formatSyncTime());
          } else {
            // Usuário fez outra alteração enquanto o envio estava em voo -> reenvia já!
            flushAgainRef.current = true;
          }
          return outcome;
        }

        reportNonBlockingSyncError(
          outcome.errorMessage ||
            'Alguns registros ficaram pendentes na nuvem, mas continuam salvos neste dispositivo.',
          isManual,
        );

        if (!outcome.quotaExceeded && retryAttemptRef.current < 6) {
          const delays = [3000, 8000, 20000, 45000, 45000, 45000];
          const delayMs = delays[retryAttemptRef.current] ?? 45000;
          retryAttemptRef.current += 1;
          retryTimerRef.current = window.setTimeout(() => {
            if (authSession.user && authSession.verified && hasAnyDirtyScope(syncMetaRef.current)) {
              void flushPendingToCloud(authSession.user, false);
            }
          }, delayMs);
        }
        return outcome;
      } catch (error) {
        reportNonBlockingSyncError(formatFriendlyCloudError(error), isManual);
        return null;
      } finally {
        isFlushingRef.current = false;
        if (flushAgainRef.current) {
          flushAgainRef.current = false;
          if (hasAnyDirtyScope(syncMetaRef.current)) {
            window.setTimeout(() => {
              if (authSession.user && authSession.verified) {
                void flushPendingToCloud(authSession.user, false);
              }
            }, 120);
          }
        }
      }
    },
    [authSession.user, authSession.verified, clearRetryTimer, createSyncCommitCallbacks, reportNonBlockingSyncError],
  );

  // Sessão e Escuta em Tempo Real no Firestore para usuário verificado
  useEffect(() => {
    let active = true;
    let unsubCloud: (() => void) | null = null;
    let unsubPhotos: (() => void) | null = null;
    const user = authSession.user;

    if (!user) {
      clearRetryTimer();
      setFirebaseUser(null);
      setCloudSessionReady(false);
      setCloudSyncStatus('local');
      setCloudSyncError(null);
      setCloudLastSyncedLabel(undefined);
      knownDocsRef.current = createEmptyKnownDocs();
      lastSyncedStateRef.current = null;
      return () => {};
    }

    if (!authSession.verified) {
      clearRetryTimer();
      setFirebaseUser(user);
      setCloudSessionReady(false);
      setCloudSyncStatus('error');
      setCloudSyncError(
        'Sua conta Google precisa estar com o e-mail verificado para sincronizar. Seus registros locais continuam funcionando.',
      );
      knownDocsRef.current = createEmptyKnownDocs();
      lastSyncedStateRef.current = null;
      return () => {};
    }

    setFirebaseUser(user);
    setCloudSessionReady(false);
    setCloudSyncError(null);
    setCloudSyncStatus('connecting');

    initializeCloudSessionForUser(user, appStateRef.current, syncMetaRef.current)
      .then((session) => {
        if (!active) return;
        knownDocsRef.current = session.knownDocs;

        // Se o usuário clicou em algo durante o carregamento inicial, preserva o campo sujo local
        const liveMeta = syncMetaRef.current;
        const pinnedSelectedDate = hasUserNavigatedDateRef.current
          ? appStateRef.current.selectedDate
          : getTodayISO();
        const resolvedState: AppState = {
          ...overlayDirtyLocalFields(
            session.mergedState,
            appStateRef.current,
            liveMeta,
          ),
          selectedDate: pinnedSelectedDate,
        };
        const resolvedMeta = overlayDirtySyncMeta(session.nextSyncMeta, liveMeta);
        syncMetaRef.current = resolvedMeta;
        saveSyncMeta(resolvedMeta);

        appStateRef.current = resolvedState;
        setRawAppState(resolvedState);
        setCloudSessionReady(true);

        const hadPartialFailure =
          session.syncOutcome.failedPaths.length > 0 || session.syncOutcome.quotaExceeded;
        const stillHasLocalDirty = hasAnyDirtyScope(resolvedMeta);

        if (hadPartialFailure) {
          lastSyncedStateRef.current = null;
          reportNonBlockingSyncError(
            session.syncOutcome.errorMessage ||
              'Alguns registros ficaram pendentes na sincronização. Seus dados locais continuam salvos.',
            manualSignInRef.current,
          );
          manualSignInRef.current = false;
        } else if (stillHasLocalDirty) {
          lastSyncedStateRef.current = session.mergedState;
          setCloudSyncStatus('syncing');
          setLocalMutationNonce((n) => n + 1);
          manualSignInRef.current = false;
        } else {
          lastSyncedStateRef.current = resolvedState;
          setCloudSyncError(null);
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
        }

        unsubCloud = subscribeToCloudState(user, {
          knownDocs: knownDocsRef.current,
          onCloudUserDoc: (patch, cloudUpdatedAtMs, fromCache) => {
            const { mergedPatch, nextUserMeta, acceptedAny } = reconcileUserDocFromCloud(
              patch,
              syncMetaRef.current,
              cloudUpdatedAtMs,
              fromCache,
            );
            syncMetaRef.current = { ...syncMetaRef.current, user: nextUserMeta };
            saveSyncMeta(syncMetaRef.current);

            if (acceptedAny && Object.keys(mergedPatch).length > 0) {
              const prev = appStateRef.current;
              const next = normalizeParsedAppState({
                ...prev,
                ...mergedPatch,
                selectedDate: prev.selectedDate,
              });
              if (JSON.stringify(next) !== JSON.stringify(prev)) {
                appStateRef.current = next;
                setRawAppState(next);
              }
              if (lastSyncedStateRef.current) {
                lastSyncedStateRef.current = {
                  ...lastSyncedStateRef.current,
                  ...mergedPatch,
                };
              }
            }
            if (!hasAnyDirtyScope(syncMetaRef.current)) {
              setCloudSyncError(null);
              setCloudSyncStatus('synced');
              setCloudLastSyncedLabel(formatSyncTime());
            }
          },
          onCloudDays: (cloudDaysMap, fromCache) => {
            const prev = appStateRef.current;
            let changedState = false;
            const nextDays = { ...prev.days };
            const nextDaysMeta = { ...syncMetaRef.current.days };

            for (const [dateId, entry] of Object.entries(cloudDaysMap)) {
              const { mergedDay, nextDayMeta, acceptedAny } = reconcileDayFromCloud(
                prev.days[dateId],
                entry.data,
                syncMetaRef.current.days[dateId],
                entry.updatedAtMs,
                fromCache,
              );
              nextDaysMeta[dateId] = nextDayMeta;
              if (acceptedAny) {
                if (JSON.stringify(prev.days[dateId]) !== JSON.stringify(mergedDay)) {
                  nextDays[dateId] = mergedDay;
                  changedState = true;
                }
                if (lastSyncedStateRef.current) {
                  lastSyncedStateRef.current = {
                    ...lastSyncedStateRef.current,
                    days: {
                      ...lastSyncedStateRef.current.days,
                      [dateId]: mergedDay,
                    },
                  };
                }
              }
            }

            syncMetaRef.current = { ...syncMetaRef.current, days: nextDaysMeta };
            saveSyncMeta(syncMetaRef.current);

            if (changedState) {
              const normalized = normalizeParsedAppState({ ...prev, days: nextDays });
              appStateRef.current = normalized;
              setRawAppState(normalized);
            }
            if (!hasAnyDirtyScope(syncMetaRef.current)) {
              setCloudSyncError(null);
              setCloudSyncStatus('synced');
              setCloudLastSyncedLabel(formatSyncTime());
            }
          },
          onCloudCollection: (key, value, cloudUpdatedAtMs, fromCache) => {
            const prev = appStateRef.current;
            const { mergedValue, nextMeta, accepted } = reconcileCollectionFromCloud(
              prev[key],
              value,
              syncMetaRef.current.collections[key],
              cloudUpdatedAtMs,
              fromCache,
            );
            syncMetaRef.current = {
              ...syncMetaRef.current,
              collections: { ...syncMetaRef.current.collections, [key]: nextMeta },
            };
            saveSyncMeta(syncMetaRef.current);

            if (accepted) {
              if (JSON.stringify(prev[key]) !== JSON.stringify(mergedValue)) {
                const normalized = normalizeParsedAppState({ ...prev, [key]: mergedValue });
                appStateRef.current = normalized;
                setRawAppState(normalized);
              }
              if (lastSyncedStateRef.current) {
                lastSyncedStateRef.current = {
                  ...lastSyncedStateRef.current,
                  [key]: mergedValue,
                };
              }
            }
            if (!hasAnyDirtyScope(syncMetaRef.current)) {
              setCloudSyncError(null);
              setCloudSyncStatus('synced');
              setCloudLastSyncedLabel(formatSyncTime());
            }
          },
          onSyncError: (msg) => {
            reportNonBlockingSyncError(msg, false);
          },
        });

        void syncProgressPhotosWithCloud(user)
          .then(() => {
            if (active) setPhotosRefreshNonce((n) => n + 1);
          })
          .catch(() => {
            // Erros de foto na inicialização não bloqueiam o restante da sessão
          });

        unsubPhotos = subscribeToCloudProgressPhotos(user, () => {
          if (active) setPhotosRefreshNonce((n) => n + 1);
        });
      })
      .catch((error) => {
        if (!active) return;
        const msg = isQuotaExceededError(error)
          ? 'A cota gratuita do Firestore foi excedida hoje. Seus dados continuam salvos localmente.'
          : formatFriendlyCloudError(error);
        reportNonBlockingSyncError(msg, manualSignInRef.current);
        manualSignInRef.current = false;
      });

    return () => {
      active = false;
      clearRetryTimer();
      unsubCloud?.();
      unsubPhotos?.();
    };
  }, [
    authSession,
    showBanner,
    reportNonBlockingSyncError,
    clearRetryTimer,
    overlayDirtyLocalFields,
  ]);

  // Envio incremental imediato (suplementos) ou debounced das alterações locais para o Firestore
  useEffect(() => {
    if (!firebaseUser || !cloudSessionReady || !authSession.verified) return;
    if (!hasAnyDirtyScope(syncMetaRef.current)) return;

    const isFast = fastSyncRequestedRef.current;
    fastSyncRequestedRef.current = false;
    const delayMs = isFast ? 80 : 450;

    const timer = window.setTimeout(() => {
      void flushPendingToCloud(firebaseUser, false);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [localMutationNonce, firebaseUser, cloudSessionReady, authSession.verified, flushPendingToCloud]);

  // Monitoramento de rede (offline sem pânico + reconexão automática)
  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (!authSession.user || !authSession.verified) return;
      retryAttemptRef.current = 0;
      if (!cloudSessionReady) {
        setAuthSession((prev) => ({ ...prev, nonce: prev.nonce + 1 }));
        return;
      }
      if (cloudSyncStatus === 'error' || hasAnyDirtyScope(syncMetaRef.current)) {
        void flushPendingToCloud(authSession.user, false);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [authSession.user, authSession.verified, cloudSessionReady, cloudSyncStatus, flushPendingToCloud]);

  const handleGoogleSignIn = useCallback(async () => {
    setCloudAuthBusy(true);
    manualSignInRef.current = true;
    try {
      const result = await signInWithGoogleAccount();
      if (result.cancelled || result.errorMessage) {
        manualSignInRef.current = false;
      }
      if (result.errorMessage) {
        showBanner('Login Google', result.errorMessage, 'error');
      }
    } finally {
      setCloudAuthBusy(false);
    }
  }, [showBanner]);

  const handleGoogleSignOut = useCallback(async () => {
    setCloudAuthBusy(true);
    try {
      await signOutGoogleAccount();
      showBanner(
        'Conta Desconectada',
        'Você saiu da conta na nuvem. Seus registros continuam salvos localmente neste dispositivo.',
        'info',
      );
    } catch {
      showBanner('Erro ao Sair', 'Não foi possível desconectar da conta agora.', 'error');
    } finally {
      setCloudAuthBusy(false);
    }
  }, [showBanner]);

  const handleForceCloudSync = useCallback(async () => {
    if (!firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      reportNonBlockingSyncError(
        'Sua conta Google precisa estar com o e-mail verificado para sincronizar.',
        true,
      );
      return;
    }

    setCloudSyncStatus('syncing');
    retryAttemptRef.current = 0;
    clearRetryTimer();
    try {
      let outcome;
      if (!cloudSessionReady) {
        const session = await initializeCloudSessionForUser(
          firebaseUser,
          appStateRef.current,
          syncMetaRef.current,
        );
        knownDocsRef.current = session.knownDocs;
        const pinnedSelectedDate = hasUserNavigatedDateRef.current
          ? appStateRef.current.selectedDate
          : getTodayISO();
        const resolvedState: AppState = {
          ...overlayDirtyLocalFields(
            session.mergedState,
            appStateRef.current,
            syncMetaRef.current,
          ),
          selectedDate: pinnedSelectedDate,
        };
        const resolvedMeta = overlayDirtySyncMeta(session.nextSyncMeta, syncMetaRef.current);
        syncMetaRef.current = resolvedMeta;
        saveSyncMeta(resolvedMeta);
        appStateRef.current = resolvedState;
        setRawAppState(resolvedState);
        setCloudSessionReady(true);
        outcome = session.syncOutcome;
        if (outcome.failedPaths.length === 0 && !outcome.quotaExceeded && !hasAnyDirtyScope(resolvedMeta)) {
          lastSyncedStateRef.current = resolvedState;
        }
      } else {
        outcome = await flushPendingToCloud(firebaseUser, true);
      }

      if (!outcome) return;

      if (outcome.failedPaths.length > 0 || outcome.quotaExceeded) {
        reportNonBlockingSyncError(
          outcome.errorMessage ||
            'Não foi possível concluir todos os registros na nuvem agora. Seus dados locais continuam intactos.',
          true,
        );
        return;
      }

      await syncProgressPhotosWithCloud(firebaseUser).catch(() => {});
      setPhotosRefreshNonce((n) => n + 1);
      const syncTime = formatSyncTime();
      setCloudSyncError(null);
      setCloudSyncStatus('synced');
      setCloudLastSyncedLabel(syncTime);
      showBanner(
        'Sincronização Manual Concluída',
        `Seus dados e fotos foram salvos e atualizados na nuvem às ${syncTime}.`,
        'sync',
      );
      void sendSystemNotification(
        'NutriFlow · Nuvem Sincronizada',
        `Sincronização manual concluída com sucesso às ${syncTime}.`,
        false,
      );
      playNotificationTone('info');
    } catch (error) {
      const msg = isQuotaExceededError(error)
        ? 'Cota diária gratuita do Firestore excedida. Tente novamente amanhã.'
        : formatFriendlyCloudError(error);
      reportNonBlockingSyncError(msg, true);
    }
  }, [
    firebaseUser,
    cloudSessionReady,
    clearRetryTimer,
    overlayDirtyLocalFields,
    flushPendingToCloud,
    showBanner,
    reportNonBlockingSyncError,
  ]);

  const handleSyncPhotoUpload = useCallback(
    async (entry: ProgressPhotoEntry) => {
      if (!firebaseUser) return;
      try {
        await uploadProgressPhotoToCloud(firebaseUser, entry);
      } catch (err) {
        if (isQuotaExceededError(err)) {
          showBanner(
            'Limite Diário Atingido',
            'A foto foi salva no aparelho, mas a cota do Firestore foi atingida hoje.',
            'error',
          );
        } else {
          showBanner(
            'Foto Salva Localmente',
            'Não foi possível enviar a foto para sua conta agora; ela será sincronizada quando a conexão voltar.',
            'info',
          );
        }
      }
    },
    [firebaseUser, showBanner],
  );

  const handleSyncPhotoDelete = useCallback(
    async (photoId: string) => {
      if (!firebaseUser) return;
      try {
        await deleteProgressPhotoFromCloud(firebaseUser, photoId);
      } catch {
        // Já removida localmente; limpeza futura ocorrerá na próxima sessão
      }
    },
    [firebaseUser],
  );

  const cloudAccountInfo: CloudAccountInfo | null = useMemo(() => {
    if (!firebaseUser) return null;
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
    workouts: [],
  };
  const todayWater = appState.days[todayISO]?.water || 0;

  const selectedDateSuppTimes = useMemo(() => {
    const prefix = `${appState.selectedDate}::`;
    const result: Record<string, string> = {};
    for (const [key, val] of Object.entries(suppTimesMap)) {
      if (key.startsWith(prefix)) {
        result[key.slice(prefix.length)] = val;
      }
    }
    return result;
  }, [suppTimesMap, appState.selectedDate]);

  const currentWaterUndoStack = waterUndoStackByDate[appState.selectedDate] || [];
  const lastWaterAddedMl =
    currentWaterUndoStack.length > 0
      ? currentWaterUndoStack[currentWaterUndoStack.length - 1]
      : 0;

  const achievements = useMemo(
    () => computeConsistencyAchievements(appState),
    [appState],
  );

  const loggedDatesSet = useMemo(() => {
    const set = new Set<string>();
    Object.entries(appState.days).forEach(([iso, day]) => {
      if (
        (day.foods?.length || 0) > 0 ||
        (Number(day.water) || 0) > 0 ||
        (day.workouts?.length || 0) > 0 ||
        (day.takenSupplements?.length || 0) > 0
      ) {
        set.add(iso);
      }
    });
    appState.weightLogs.forEach((w) => {
      if (w.date) set.add(w.date);
    });
    appState.bodyMeasurements.forEach((m) => {
      if (m.date) set.add(m.date);
    });
    return set;
  }, [appState.days, appState.weightLogs, appState.bodyMeasurements]);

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
      todayISORef.current = todayKey;
      setTodayISO(todayKey);
      setAppState((prev) => {
        const current = prev.days[todayKey] || {
          water: 0,
          foods: [],
          takenSupplements: [],
          workouts: [],
        };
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
  }, [showBanner, setAppState]);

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
      if (clean === 'workout') {
        setActiveTab('dashboard');
        setPendingShortcutAction({ type: 'workout', nonce: Date.now() });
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
    todayISO,
    triggerWaterReminder,
  ]);

  // Detecção automática de virada de dia (meia-noite local, retomada do 2º plano e reabertura)
  const checkDayRollover = useCallback(() => {
    const nextToday = getTodayISO();
    const prevToday = todayISORef.current;
    if (nextToday === prevToday) return;

    todayISORef.current = nextToday;
    setTodayISO(nextToday);
    hasUserNavigatedDateRef.current = false;
    setAppState((prev) => {
      if (prev.selectedDate === nextToday) return prev;
      return {
        ...prev,
        selectedDate: nextToday,
      };
    });
  }, [setAppState]);

  useEffect(() => {
    checkDayRollover();

    let midnightTimer: number | null = null;
    const armMidnightTimer = () => {
      if (midnightTimer) {
        window.clearTimeout(midnightTimer);
      }
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        250,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        checkDayRollover();
        armMidnightTimer();
      }, delayMs);
    };
    armMidnightTimer();

    const intervalId = window.setInterval(() => {
      checkDayRollover();
    }, 15000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkDayRollover();
        const curState = appStateRef.current;
        if (curState.reminder.enabled) {
          const curWater = curState.days[getTodayISO()]?.water || 0;
          scheduleCapacitorWaterReminders(curState.reminder, curState.profile, curWater);
        }
      }
    };

    const handleWindowFocus = () => {
      checkDayRollover();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pageshow', handleWindowFocus);

    let capAppListenerPromise: Promise<{ remove: () => Promise<void> }> | null = null;
    if (isRunningInCapacitorNative()) {
      capAppListenerPromise = CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          checkDayRollover();
        }
      });
    }

    return () => {
      if (midnightTimer) window.clearTimeout(midnightTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pageshow', handleWindowFocus);
      capAppListenerPromise?.then((h) => h.remove()).catch(() => {});
    };
  }, [checkDayRollover]);

  const handleChangeDate = (date: string) => {
    const currentToday = getTodayISO();
    if (currentToday !== todayISORef.current) {
      todayISORef.current = currentToday;
      setTodayISO(currentToday);
    }
    const nextDate = date || currentToday;
    hasUserNavigatedDateRef.current = nextDate !== currentToday;
    setAppState((prev) => ({
      ...prev,
      selectedDate: nextDate,
    }));
  };

  const handleAddWater = (ml: number) => {
    const amount = Math.round(Number(ml) || 0);
    if (amount <= 0) return;
    const targetDate = appStateRef.current.selectedDate;
    const prevWater = Number(appStateRef.current.days[targetDate]?.water) || 0;
    const nextWater = Math.max(0, prevWater + amount);

    setWaterUndoStackByDate((prev) => {
      const stack = prev[targetDate] || [];
      return {
        ...prev,
        [targetDate]: [...stack.slice(-24), amount],
      };
    });

    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [], takenSupplements: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            water: Math.max(0, (Number(current.water) || 0) + amount),
          },
        },
      };
    });
    playNotificationTone('water');
    showBanner(
      'Hidratação Atualizada',
      `+${amount} ml registrados (${nextWater} ml em ${targetDate === todayISO ? 'hoje' : formatDateBR(targetDate)}).`,
      'success',
      {
        undoLabel: 'Desfazer',
        durationMs: 6000,
        onUndo: () => {
          setWaterUndoStackByDate((prev) => {
            const stack = prev[targetDate] || [];
            if (stack.length === 0) return prev;
            const idx = stack.lastIndexOf(amount);
            const nextStack =
              idx >= 0 ? [...stack.slice(0, idx), ...stack.slice(idx + 1)] : stack.slice(0, -1);
            return { ...prev, [targetDate]: nextStack };
          });
          setAppState((prev) => {
            const current = prev.days[targetDate];
            if (!current) return prev;
            return {
              ...prev,
              days: {
                ...prev.days,
                [targetDate]: {
                  ...current,
                  water: Math.max(0, (Number(current.water) || 0) - amount),
                },
              },
            };
          });
        },
      },
    );
  };

  const handleUndoLastWater = () => {
    const targetDate = appStateRef.current.selectedDate;
    const stack = waterUndoStackByDate[targetDate] || [];
    if (stack.length === 0) return;
    const lastMl = stack[stack.length - 1];

    setWaterUndoStackByDate((prev) => ({
      ...prev,
      [targetDate]: (prev[targetDate] || []).slice(0, -1),
    }));

    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [], takenSupplements: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            water: Math.max(0, (Number(current.water) || 0) - lastMl),
          },
        },
      };
    });
    showBanner('Hidratação Atualizada', `-${lastMl} ml desfeitos.`, 'info');
  };

  const handleResetWater = () => {
    const targetDate = appStateRef.current.selectedDate;
    const currentWater = Number(appStateRef.current.days[targetDate]?.water) || 0;
    if (currentWater <= 0) return;

    setConfirmState({
      open: true,
      title: 'Zerar hidratação?',
      message: `Deseja zerar os ${currentWater} ml de água registrados em ${formatDateBR(targetDate)}?`,
      onConfirm: () => {
        setWaterUndoStackByDate((prev) => ({
          ...prev,
          [targetDate]: [],
        }));
        setAppState((prev) => {
          const current = prev.days[targetDate] || { water: 0, foods: [], takenSupplements: [] };
          return {
            ...prev,
            days: {
              ...prev.days,
              [targetDate]: { ...current, water: 0 },
            },
          };
        });
        showBanner('Hidratação Zerada', `Registro de água de ${formatDateBR(targetDate)} zerado.`, 'info');
      },
    });
  };

  const handleUpdateWaterPresets = (nextPresets: WaterPreset[]) => {
    setAppState((prev) => ({
      ...prev,
      waterPresets: nextPresets,
    }));
    showBanner('Botões de Água Atualizados', 'Seus atalhos rápidos de hidratação foram salvos.', 'success');
  };

  const handleAddSupplement = (item: Omit<SupplementItem, 'id'>) => {
    const cleanName = item.name.trim().slice(0, 60);
    if (!cleanName) return;
    const cleanHint = typeof item.timeHint === 'string' ? item.timeHint.trim().slice(0, 30) : '';
    const newItem: SupplementItem = {
      name: cleanName,
      dose: (item.dose.trim() || '1 dose').slice(0, 40),
      id: `sup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    };
    if (cleanHint) {
      newItem.timeHint = cleanHint;
    }
    setAppState((prev) => ({
      ...prev,
      supplements: [...prev.supplements, newItem],
    }));
    showBanner('Suplemento Adicionado', `"${newItem.name}" adicionado ao seu checklist diário.`, 'success');
  };

  const handleRemoveSupplement = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      supplements: prev.supplements.filter((s) => s.id !== id),
    }));
  };

  const applyMarkSupplements = (rawDoseIds: string[]) => {
    const targetDate = appStateRef.current.selectedDate;
    const targetDay = appStateRef.current.days[targetDate];
    const existingList = targetDay?.takenSupplements || [];
    const existingSet = new Set(existingList);
    const checklist = expandSupplementChecklist(appStateRef.current.supplements);
    const entryById = new Map(checklist.map((item) => [item.doseId, item]));

    const seenIds = new Set<string>();
    const pendingEntries = rawDoseIds
      .filter((id) => {
        if (!id || seenIds.has(id) || existingSet.has(id)) return false;
        seenIds.add(id);
        return true;
      })
      .map(
        (id) =>
          entryById.get(id) ?? {
            doseId: id,
            baseId: id,
            name: 'Suplemento',
            displayName: 'Suplemento',
            dose: '',
            isWhey: false,
            doseNumber: null,
            autoWaterMl: 0,
            autoCalories: 0,
            autoProteinG: 0,
          },
      );

    if (pendingEntries.length === 0) return;

    const newIds = pendingEntries.map((item) => item.doseId);
    const addedWaterMl = pendingEntries.reduce((sum, item) => sum + item.autoWaterMl, 0);
    const wheyMarkedCount = pendingEntries.filter((item) => item.isWhey).length;
    const foodWheyCount = wheyMarkedCount > 0 ? countWheyFoodDoses(targetDay?.foods || []) : 0;
    const prevWheyDoses =
      wheyMarkedCount > 0
        ? getCheckedWheyDosesCount(existingList, appStateRef.current.supplements)
        : 0;
    const nextWheyDoses =
      wheyMarkedCount > 0
        ? getCheckedWheyDosesCount([...existingList, ...newIds], appStateRef.current.supplements)
        : 0;
    const addedWheyNutritionDoses = Math.max(
      0,
      Math.max(0, nextWheyDoses - foodWheyCount) - Math.max(0, prevWheyDoses - foodWheyCount),
    );
    const addedCalories = addedWheyNutritionDoses * WHEY_DOSE_CALORIES;
    const addedProteinG = addedWheyNutritionDoses * WHEY_DOSE_PROTEIN_G;

    const timeNow = getCurrentTimeHHMM();
    setSuppTimesMap((prev) => {
      const next = { ...prev };
      for (const id of newIds) {
        next[`${targetDate}::${id}`] = timeNow;
      }
      saveSupplementTimesMap(next);
      return next;
    });

    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [], takenSupplements: [] };
      const existing = current.takenSupplements || [];
      const idsToAdd = newIds.filter((id) => !existing.includes(id));
      if (idsToAdd.length === 0) return prev;
      const actualWaterDelta = idsToAdd.reduce(
        (sum, id) => sum + (entryById.get(id)?.autoWaterMl || 0),
        0,
      );
      const currentWater = Number(current.water) || 0;
      const nextWater =
        actualWaterDelta > 0
          ? Math.min(20000, currentWater + actualWaterDelta)
          : currentWater;
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            water: nextWater,
            takenSupplements: [...existing, ...idsToAdd],
          },
        },
      };
    });

    if (pendingEntries.length === 1) {
      const [single] = pendingEntries;
      showBanner(
        single.isWhey ? 'Dose Registrada' : 'Suplemento Marcado',
        single.isWhey
          ? addedWheyNutritionDoses > 0
            ? `"${single.displayName}" marcada (+${addedCalories} kcal, +${addedProteinG} g prot, +${single.autoWaterMl} ml água).`
            : `"${single.displayName}" marcada (+${single.autoWaterMl} ml água; proteína já lançada nos alimentos).`
          : single.autoWaterMl > 0
            ? `"${single.displayName}" marcado como tomado (+${single.autoWaterMl} ml de água).`
            : `"${single.displayName}" marcado como tomado.`,
        'success',
      );
      return;
    }

    const summaryParts: string[] = [];
    if (addedCalories > 0) summaryParts.push(`+${addedCalories} kcal`);
    if (addedProteinG > 0) summaryParts.push(`+${addedProteinG} g prot`);
    if (addedWaterMl > 0) summaryParts.push(`+${addedWaterMl} ml água`);
    const namesLabel = pendingEntries.map((item) => item.displayName).join(' e ');
    const wheyAlreadyInFoods = wheyMarkedCount > 0 && addedWheyNutritionDoses === 0;
    const detailsText =
      summaryParts.length > 0
        ? wheyAlreadyInFoods
          ? `${summaryParts.join(', ')}; proteína já lançada nos alimentos`
          : summaryParts.join(', ')
        : '';

    showBanner(
      'Whey + Creatina Registrados',
      detailsText
        ? `${namesLabel} marcados (${detailsText}).`
        : `${namesLabel} marcados como tomados.`,
      'success',
    );
  };

  const handleToggleSupplementTaken = (doseId: string) => {
    const targetDate = appStateRef.current.selectedDate;
    const targetDay = appStateRef.current.days[targetDate];
    const existingList = targetDay?.takenSupplements || [];
    const wasTaken = existingList.includes(doseId);

    if (!wasTaken) {
      applyMarkSupplements([doseId]);
      return;
    }

    const checklist = expandSupplementChecklist(appStateRef.current.supplements);
    const entry = checklist.find((item) => item.doseId === doseId);
    const displayName = entry?.displayName || 'Suplemento';
    const autoWaterMl = entry ? entry.autoWaterMl : getSupplementAutoWaterMl(displayName);
    const isWhey = Boolean(entry?.isWhey);
    const foodWheyCount = isWhey ? countWheyFoodDoses(targetDay?.foods || []) : 0;
    const prevWheyDoses = isWhey
      ? getCheckedWheyDosesCount(existingList, appStateRef.current.supplements)
      : 0;
    const nextTakenPreview = existingList.filter((x) => x !== doseId);
    const nextWheyDoses = isWhey
      ? getCheckedWheyDosesCount(nextTakenPreview, appStateRef.current.supplements)
      : 0;
    const nutritionDeltaChanged =
      isWhey &&
      Math.max(0, nextWheyDoses - foodWheyCount) !== Math.max(0, prevWheyDoses - foodWheyCount);

    const timeKey = `${targetDate}::${doseId}`;

    setSuppTimesMap((prev) => {
      const next = { ...prev };
      delete next[timeKey];
      saveSupplementTimesMap(next);
      return next;
    });

    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [], takenSupplements: [] };
      const existing = current.takenSupplements || [];
      if (!existing.includes(doseId)) return prev;
      const nextTaken = existing.filter((x) => x !== doseId);
      const currentWater = Number(current.water) || 0;
      const nextWater =
        autoWaterMl > 0 ? Math.max(0, currentWater - autoWaterMl) : currentWater;
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            water: nextWater,
            takenSupplements: nextTaken,
          },
        },
      };
    });

    showBanner(
      'Marcação Removida',
      isWhey
        ? nutritionDeltaChanged
          ? `"${displayName}" desmarcada (-${WHEY_DOSE_CALORIES} kcal, -${WHEY_DOSE_PROTEIN_G} g prot, -${WHEY_DOSE_WATER_ML} ml água).`
          : `"${displayName}" desmarcada (-${WHEY_DOSE_WATER_ML} ml água).`
        : autoWaterMl > 0
          ? `"${displayName}" desmarcado (-${autoWaterMl} ml de água).`
          : `"${displayName}" desmarcado.`,
      'info',
    );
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
      showBanner('Notificações Nativas Ativas', 'Permissão de notificação do Android concedida para o APK NutriFlow.', 'success');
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
      showBanner('Push Ativo', 'As notificações do sistema já estão liberadas.', 'success');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await sendSystemNotification('Notificações Ativadas!', 'Você receberá avisos para beber água e acompanhar suas metas.');
      showBanner('Notificações Ativadas', 'Avisos de hidratação liberados neste dispositivo.', 'success');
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
    showBanner('Alimento Atualizado', `"${updated.name}" foi atualizado na sua lista.`, 'success');
  };

  const handleDeleteCustomFood = (foodId: string) => {
    setAppState((prev) => ({
      ...prev,
      customFoods: prev.customFoods.filter((f) => f.id !== foodId),
    }));
  };

  const handleAddFood = (item: LoggedFoodItem) => {
    const targetDate = appStateRef.current.selectedDate;
    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            foods: [...current.foods, item],
          },
        },
      };
    });
    showBanner(
      'Alimento Adicionado',
      `${item.name} (${item.calories} kcal) salvo em ${item.meal}.`,
      'success',
      {
        undoLabel: 'Desfazer',
        durationMs: 6000,
        onUndo: () => {
          setAppState((prev) => {
            const current = prev.days[targetDate];
            if (!current) return prev;
            const nextFoods = current.foods.filter((f) => f.id !== item.id);
            if (nextFoods.length === current.foods.length) return prev;
            return {
              ...prev,
              days: {
                ...prev.days,
                [targetDate]: {
                  ...current,
                  foods: nextFoods,
                },
              },
            };
          });
        },
      },
    );
  };

  const handleAddMultipleFoods = (items: LoggedFoodItem[]) => {
    if (items.length === 0) return;
    const targetDate = appStateRef.current.selectedDate;
    const addedIds = new Set(items.map((i) => i.id));
    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            foods: [...current.foods, ...items],
          },
        },
      };
    });
    showBanner(
      'Itens Adicionados',
      `${items.length} ${items.length === 1 ? 'item adicionado' : 'itens adicionados'} em ${formatDateBR(targetDate)}.`,
      'success',
      {
        undoLabel: 'Desfazer',
        durationMs: 6000,
        onUndo: () => {
          setAppState((prev) => {
            const current = prev.days[targetDate];
            if (!current) return prev;
            const nextFoods = current.foods.filter((f) => !addedIds.has(f.id));
            if (nextFoods.length === current.foods.length) return prev;
            return {
              ...prev,
              days: {
                ...prev.days,
                [targetDate]: {
                  ...current,
                  foods: nextFoods,
                },
              },
            };
          });
        },
      },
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
    showBanner('Item Atualizado', `"${updated.name}" foi atualizado.`, 'success');
  };

  const handleRemoveFood = (foodId: string, targetDateOverride?: string) => {
    const targetDate = targetDateOverride || appStateRef.current.selectedDate;
    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            foods: current.foods.filter((f) => f.id !== foodId),
          },
        },
      };
    });
  };

  const handleRequestRemoveFood = (item: LoggedFoodItem) => {
    const targetDate = appStateRef.current.selectedDate;
    setConfirmState({
      open: true,
      title: 'Excluir alimento?',
      message: `Deseja remover "${item.name}" (${item.calories} kcal · ${item.meal}) do registro de ${formatDateBR(targetDate)}?`,
      onConfirm: () => {
        const existingFoods = appStateRef.current.days[targetDate]?.foods || [];
        const originalIndex = existingFoods.findIndex((f) => f.id === item.id);
        handleRemoveFood(item.id, targetDate);
        showBanner(
          'Alimento Removido',
          `"${item.name}" foi excluído da refeição.`,
          'success',
          {
            undoLabel: 'Desfazer',
            durationMs: 6000,
            onUndo: () => {
              setAppState((prev) => {
                const current = prev.days[targetDate] || {
                  water: 0,
                  foods: [],
                  takenSupplements: [],
                  workouts: [],
                };
                if (current.foods.some((f) => f.id === item.id)) {
                  return prev;
                }
                const nextFoods = [...current.foods];
                const insertAt =
                  originalIndex >= 0 && originalIndex <= nextFoods.length
                    ? originalIndex
                    : nextFoods.length;
                nextFoods.splice(insertAt, 0, item);
                return {
                  ...prev,
                  days: {
                    ...prev.days,
                    [targetDate]: {
                      ...current,
                      foods: nextFoods,
                    },
                  },
                };
              });
            },
          },
        );
      },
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
      'success',
    );
  };

  const handleCopyMealFromDate = (
    sourceDate: string,
    sourceMeal: MealCategory,
    targetMeal: MealCategory,
  ) => {
    const targetDate = appStateRef.current.selectedDate;
    const sourceFoods = (appStateRef.current.days[sourceDate]?.foods || []).filter(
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
    const addedIds = new Set(copiedItems.map((i) => i.id));

    setAppState((prev) => {
      const current = prev.days[targetDate] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDate]: {
            ...current,
            foods: [...current.foods, ...copiedItems],
          },
        },
      };
    });

    showBanner(
      'Refeição Copiada',
      `${sourceMeal} (${copiedItems.length} ${copiedItems.length === 1 ? 'item' : 'itens'}) de ${formatDateBR(sourceDate)} copiada para ${targetMeal}.`,
      'success',
      {
        undoLabel: 'Desfazer',
        durationMs: 6000,
        onUndo: () => {
          setAppState((prev) => {
            const current = prev.days[targetDate];
            if (!current) return prev;
            const nextFoods = current.foods.filter((f) => !addedIds.has(f.id));
            if (nextFoods.length === current.foods.length) return prev;
            return {
              ...prev,
              days: {
                ...prev.days,
                [targetDate]: {
                  ...current,
                  foods: nextFoods,
                },
              },
            };
          });
        },
      },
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
    showBanner('Favorito Salvo', `"${name}" salvo em Refeições Favoritas.`, 'success');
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
    showBanner('Favorito Lançado', `"${fav.name}" adicionado em ${targetMeal}.`, 'success');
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

  const sanitizeBodyMeasurementEntry = (entry: BodyMeasurementLog): BodyMeasurementLog => {
    const clean: BodyMeasurementLog = {
      id: entry.id,
      date: entry.date,
      note: typeof entry.note === 'string' ? entry.note.trim().slice(0, 160) : '',
    };
    const cmFields = ['waistCm', 'abdomenCm', 'hipCm', 'chestCm', 'armCm', 'thighCm'] as const;
    for (const field of cmFields) {
      const val = entry[field];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 15 && val <= 280) {
        clean[field] = Math.round(val * 10) / 10;
      }
    }
    return clean;
  };

  const handleAddWeightLog = (rawLog: WeightLog, options?: { waistCm?: number }) => {
    const clampedWeight = Math.round(Math.min(400, Math.max(20, Number(rawLog.weight) || 70)) * 10) / 10;
    const log: WeightLog = {
      date: rawLog.date || getTodayISO(),
      weight: clampedWeight,
      note: String(rawLog.note || '').trim().slice(0, 160),
    };
    const rawWaist = options?.waistCm;
    const validWaist =
      typeof rawWaist === 'number' &&
      Number.isFinite(rawWaist) &&
      rawWaist >= 40 &&
      rawWaist <= 200
        ? Math.round(rawWaist * 10) / 10
        : undefined;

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

      let nextBodyMeasurements = prev.bodyMeasurements;
      if (validWaist !== undefined) {
        let targetIdx = -1;
        for (let i = prev.bodyMeasurements.length - 1; i >= 0; i--) {
          if (prev.bodyMeasurements[i]?.date === log.date) {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx >= 0) {
          const existing = prev.bodyMeasurements[targetIdx];
          const updatedEntry = sanitizeBodyMeasurementEntry({
            ...existing,
            waistCm: validWaist,
          });
          nextBodyMeasurements = prev.bodyMeasurements
            .map((m, idx) => (idx === targetIdx ? updatedEntry : m))
            .sort((a, b) => a.date.localeCompare(b.date));
        } else {
          const newEntry = sanitizeBodyMeasurementEntry({
            id: `meas_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            date: log.date,
            note: '',
            waistCm: validWaist,
          });
          nextBodyMeasurements = [...prev.bodyMeasurements, newEntry].sort((a, b) =>
            a.date.localeCompare(b.date),
          );
        }
      }

      return {
        ...prev,
        profile: nextProfile,
        weightLogs: nextLogs,
        bodyMeasurements: nextBodyMeasurements,
      };
    });

    const wDelta = Math.round((log.weight - oldWeight) * 10) / 10;
    const kcalDelta = nextTargets.targetCalories - oldTargets.targetCalories;
    const protDelta = nextTargets.proteinGrams - oldTargets.proteinGrams;
    const waterDelta = nextTargets.recommendedWater - oldTargets.waterTarget;
    const waistSuffix =
      validWaist !== undefined ? ` · Cintura: ${validWaist.toFixed(1).replace('.', ',')} cm` : '';

    const fmtSigned = (v: number, unit: string) =>
      v > 0 ? `+${v}${unit}` : `${v}${unit}`;

    if (kcalDelta !== 0 || waterDelta !== 0 || protDelta !== 0) {
      const wLabel = wDelta !== 0 ? ` (${wDelta > 0 ? `+${wDelta.toFixed(1)}` : wDelta.toFixed(1)} kg)` : '';
      showBanner(
        'Metabolismo Recalculado',
        `Novo peso: ${log.weight.toFixed(1)} kg${wLabel}${waistSuffix} · Meta ajustada: ${fmtSigned(kcalDelta, ' kcal')}, ${fmtSigned(protDelta, 'g')} prot. e ${fmtSigned(waterDelta, ' ml')} água.`,
        'success',
      );
    } else {
      showBanner(
        validWaist !== undefined ? 'Peso e Cintura Registrados' : 'Peso Registrado',
        `Peso atualizado para ${log.weight.toFixed(1)} kg${waistSuffix} · Meta mantida em ${nextTargets.targetCalories} kcal e ${nextTargets.recommendedWater} ml de água.`,
        'success',
      );
    }
  };

  const handleEditWeightLog = (index: number, rawUpdated: WeightLog) => {
    const clampedWeight =
      Math.round(Math.min(400, Math.max(20, Number(rawUpdated.weight) || 70)) * 10) / 10;
    const updated: WeightLog = {
      date: rawUpdated.date || getTodayISO(),
      weight: clampedWeight,
      note: String(rawUpdated.note || '').trim().slice(0, 160),
    };
    setAppState((prev) => {
      const nextLogs = prev.weightLogs
        .map((w, i) => (i === index ? updated : w))
        .sort((a, b) => a.date.localeCompare(b.date));
      const latest = nextLogs[nextLogs.length - 1];
      return {
        ...prev,
        profile: latest ? { ...prev.profile, weight: latest.weight } : prev.profile,
        weightLogs: nextLogs,
      };
    });
    showBanner(
      'Pesagem Atualizada',
      `Registro de ${formatDateBR(updated.date)} atualizado para ${updated.weight.toFixed(1)} kg.`,
      'success',
    );
  };

  const handleDeleteWeightLog = (index: number) => {
    setAppState((prev) => {
      const nextLogs = prev.weightLogs.filter((_, i) => i !== index);
      const latest = nextLogs[nextLogs.length - 1];
      return {
        ...prev,
        profile: latest ? { ...prev.profile, weight: latest.weight } : prev.profile,
        weightLogs: nextLogs,
      };
    });
    showBanner('Pesagem Excluída', 'O registro de peso foi removido do histórico.', 'success');
  };

  const handleAddBodyMeasurement = (rawEntry: BodyMeasurementLog) => {
    setAppState((prev) => {
      let targetIdx = -1;
      for (let i = prev.bodyMeasurements.length - 1; i >= 0; i--) {
        if (prev.bodyMeasurements[i]?.date === rawEntry.date) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx >= 0) {
        const existing = prev.bodyMeasurements[targetIdx];
        const merged = sanitizeBodyMeasurementEntry({
          ...existing,
          ...rawEntry,
          id: existing.id,
          date: existing.date,
          note: rawEntry.note?.trim() ? rawEntry.note : existing.note,
        });
        return {
          ...prev,
          bodyMeasurements: prev.bodyMeasurements
            .map((m, idx) => (idx === targetIdx ? merged : m))
            .sort((a, b) => a.date.localeCompare(b.date)),
        };
      }
      const clean = sanitizeBodyMeasurementEntry(rawEntry);
      return {
        ...prev,
        bodyMeasurements: [...prev.bodyMeasurements, clean].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      };
    });
    showBanner('Medidas Salvas', `Registro de ${formatDateBR(rawEntry.date)} salvo com sucesso.`, 'success');
  };

  const handleDeleteBodyMeasurement = (id: string) => {
    setAppState((prev) => ({
      ...prev,
      bodyMeasurements: prev.bodyMeasurements.filter((m) => m.id !== id),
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

  const handleAddWorkout = (entry: Omit<WorkoutLog, 'id'>, targetDateISO?: string) => {
    const newWorkout: WorkoutLog = {
      ...entry,
      id: `wk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setAppState((prev) => {
      const dateKey = targetDateISO || prev.selectedDate;
      const current = prev.days[dateKey] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [dateKey]: {
            ...current,
            workouts: [...(current.workouts || []), newWorkout],
          },
        },
      };
    });
    showBanner(
      'Treino Registrado',
      `${entry.name} (${entry.durationMin} min · -${entry.caloriesBurned} kcal) salvo.`,
      'success',
    );
  };

  const handleUpdateWorkout = (updated: WorkoutLog, targetDateISO?: string) => {
    setAppState((prev) => {
      const dateKey = targetDateISO || prev.selectedDate;
      const current = prev.days[dateKey] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [dateKey]: {
            ...current,
            workouts: (current.workouts || []).map((w) => (w.id === updated.id ? updated : w)),
          },
        },
      };
    });
    showBanner(
      'Treino Atualizado',
      `${updated.name} (${updated.durationMin} min · -${updated.caloriesBurned} kcal) atualizado.`,
      'success',
    );
  };

  const handleRemoveWorkout = (id: string, targetDateISO?: string) => {
    setAppState((prev) => {
      const dateKey = targetDateISO || prev.selectedDate;
      const current = prev.days[dateKey] || { water: 0, foods: [] };
      return {
        ...prev,
        days: {
          ...prev.days,
          [dateKey]: {
            ...current,
            workouts: (current.workouts || []).filter((w) => w.id !== id),
          },
        },
      };
    });
    showBanner('Treino Excluído', 'O treino foi removido do registro do dia.', 'success');
  };

  const handleSaveProfile = (nextProfile: UserProfile) => {
    setAppState((prev) => ({
      ...prev,
      profile: nextProfile,
    }));
    showBanner('Perfil Salvo', 'Suas metas de calorias, macronutrientes e água foram atualizadas.', 'success');
  };

  const handleUpdateTargetWeight = (nextTarget?: number) => {
    setAppState((prev) => {
      const nextProfile: UserProfile = { ...prev.profile };
      if (typeof nextTarget === 'number' && Number.isFinite(nextTarget) && nextTarget >= 20 && nextTarget <= 400) {
        nextProfile.targetWeight = Math.round(nextTarget * 10) / 10;
      } else {
        delete nextProfile.targetWeight;
      }
      return {
        ...prev,
        profile: nextProfile,
      };
    });
    showBanner(
      nextTarget ? 'Meta de Peso Salva' : 'Meta de Peso Removida',
      nextTarget
        ? `Peso desejado definido em ${nextTarget.toFixed(1)} kg.`
        : 'A linha de meta foi removida do gráfico de peso.',
      'success',
    );
  };

  const handleCompleteOnboarding = (initialProfile: UserProfile) => {
    const today = getTodayISO();
    setAppState((prev) => ({
      ...prev,
      onboardingCompleted: true,
      selectedDate: today,
      profile: initialProfile,
      weightLogs: [{ date: today, weight: initialProfile.weight, note: 'Peso inicial' }],
    }));
    setActiveTab('dashboard');
    showBanner(
      `Bem-vindo, ${initialProfile.name}!`,
      'Suas metas diárias de calorias, macros e água foram configuradas.',
      'success',
    );
  };

  const handleExportBackup = async (mode: ExportActionMode) => {
    try {
      await exportBackupJson(
        appState,
        (title, message, bannerMode) => showBanner(title, message, bannerMode ?? 'download'),
        mode,
      );
    } catch {
      showBanner('Erro no Backup', 'Não foi possível gerar o arquivo de backup JSON.', 'error');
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
          setAppState({ ...restored, selectedDate: getTodayISO() });
          setActiveTab('dashboard');
          showBanner('Backup Restaurado', 'Seu perfil, histórico de refeições, água e pesos foram restaurados.', 'success');
        },
      });
    } catch {
      showBanner(
        'Arquivo Inválido',
        'O arquivo selecionado não é um backup válido do NutriFlow (.json).',
        'error',
      );
    }
  };

  const handleToggleAutoBackup = (enabled: boolean) => {
    const nextCfg = { ...autoBackupConfig, enabled };
    saveAutoBackupConfig(nextCfg);
    setAutoBackupConfig(nextCfg);
    if (enabled) {
      const res = maybeRunWeeklyAutoBackup(appStateRef.current);
      if (res.ran) {
        setAutoBackupConfig({ enabled: true, lastSavedAt: res.savedAt });
      }
      showBanner(
        'Backup Semanal Ativado',
        'Uma cópia automática dos seus dados será salva a cada 7 dias neste dispositivo.',
        'success',
      );
    } else {
      showBanner(
        'Backup Semanal Desativado',
        'O backup automático foi pausado; o backup manual continua disponível.',
        'info',
      );
    }
  };

  const handleDownloadAutoBackup = async () => {
    try {
      await downloadLatestAutoBackup(
        appStateRef.current,
        (title, message, bannerMode) => showBanner(title, message, bannerMode ?? 'download'),
        'save_and_share',
      );
    } catch {
      showBanner('Erro no Backup Automático', 'Não foi possível baixar o backup semanal em JSON.', 'error');
    }
  };

  const handleRestoreAutoBackup = () => {
    const stored = loadStoredAutoBackup();
    if (!stored) {
      showBanner(
        'Nenhum Backup Semanal',
        'Ainda não existe uma cópia semanal automática salva neste aparelho.',
        'info',
      );
      return;
    }
    const normalized = normalizeParsedAppState(stored.data);
    setConfirmState({
      open: true,
      title: 'Restaurar Backup Semanal',
      message: `Deseja restaurar a cópia automática salva em ${formatDateBR(stored.dateISO)} para "${normalized.profile.name || 'Usuário'}"? Os dados atuais neste aparelho serão substituídos.`,
      onConfirm: () => {
        setAppState({ ...normalized, selectedDate: getTodayISO() });
        setActiveTab('dashboard');
        showBanner('Backup Restaurado', 'Seus dados foram restaurados a partir do backup semanal.', 'success');
      },
    });
  };

  const handleRequestResetAll = () => {
    setConfirmState({
      open: true,
      title: 'Resetar todos os dados',
      message: 'Isso apagará seu histórico de refeições, água, pesagens e configurações salvas neste dispositivo. Deseja continuar?',
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(SYNC_META_STORAGE_KEY);
        localStorage.removeItem(SUPP_TIMES_STORAGE_KEY);
        setSuppTimesMap({});
        setWaterUndoStackByDate({});
        syncMetaRef.current = createEmptySyncMeta();
        void clearAllProgressPhotos();
        const fresh = getDefaultState();
        appStateRef.current = fresh;
        setRawAppState(fresh);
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
          onUndo={handleBannerUndo}
          onDismiss={dismissBanner}
        />
        <OnboardingScreen
          onComplete={handleCompleteOnboarding}
          onGoogleSignIn={handleGoogleSignIn}
          googleSigningIn={cloudAuthBusy}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24 md:pb-10 overflow-x-hidden w-full">
      {splashPhase !== 'hidden' && <SplashScreen fadingOut={splashPhase === 'fading'} />}
      <AlertBanner
        alert={alert}
        onQuickAddWater={(ml) => {
          handleAddWater(ml);
          dismissBanner();
        }}
        onUndo={handleBannerUndo}
        onDismiss={dismissBanner}
      />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        selectedDate={appState.selectedDate}
        todayISO={todayISO}
        onChangeDate={handleChangeDate}
        markedDates={loggedDatesSet}
      />

      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 min-w-0">
        {activeTab === 'dashboard' && (
          <DashboardTab
            selectedDate={appState.selectedDate}
            todayISO={todayISO}
            dayData={selectedDay}
            days={appState.days}
            weightLogs={appState.weightLogs}
            yesterdayFoodsCount={yesterdayFoods.length}
            targets={targets}
            userWeightKg={appState.profile.weight}
            reminder={appState.reminder}
            customFoods={appState.customFoods}
            favoriteMeals={appState.favoriteMeals}
            waterPresets={appState.waterPresets}
            bottleSizeMl={normalizeBottleSizeMl(appState.profile.bottleSizeMl)}
            supplements={appState.supplements}
            supplementTakenTimes={selectedDateSuppTimes}
            lastWaterAddedMl={lastWaterAddedMl}
            workoutCalorieCredit={Boolean(appState.profile.workoutCalorieCredit)}
            isOffline={!isOnline}
            cloudConnected={Boolean(cloudAccountInfo)}
            cloudSyncStatus={cloudSyncStatus}
            cloudSyncError={cloudSyncError}
            cloudLastSyncedLabel={cloudLastSyncedLabel}
            cloudHydrating={Boolean(
              firebaseUser &&
                authSession.verified &&
                !cloudSessionReady &&
                cloudSyncStatus === 'connecting',
            )}
            onForceCloudSync={handleForceCloudSync}
            onGoToWeighIn={() => {
              setActiveTab('weight');
              setEvolucaoFocusSignal({ section: 'weight', nonce: Date.now() });
            }}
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
            onUndoLastWater={handleUndoLastWater}
            onResetWater={handleResetWater}
            onUpdateWaterPresets={handleUpdateWaterPresets}
            onAddSupplement={handleAddSupplement}
            onRemoveSupplement={handleRemoveSupplement}
            onToggleSupplementTaken={handleToggleSupplementTaken}
            onMarkSupplementsCombo={applyMarkSupplements}
            onToggleReminder={handleToggleReminder}
            onChangeReminderInterval={handleChangeReminderInterval}
            onUpdateQuietHours={handleUpdateQuietHours}
            onRequestPushPermission={handleRequestPushPermission}
            onTestReminder={() => triggerWaterReminder(true)}
            onAddFood={handleAddFood}
            onAddMultipleFoods={handleAddMultipleFoods}
            onUpdateLoggedFood={handleUpdateLoggedFood}
            onRequestRemoveFood={handleRequestRemoveFood}
            onRequestClearTodayFoods={handleRequestClearTodayFoods}
            onCopyFromYesterday={handleCopyFromYesterday}
            onCopyMealFromDate={handleCopyMealFromDate}
            onSaveFavoriteMeal={handleSaveFavoriteMeal}
            onApplyFavoriteMeal={handleApplyFavoriteMeal}
            onDeleteFavoriteMeal={handleDeleteFavoriteMeal}
            onToggleWorkoutCalorieCredit={handleToggleWorkoutCalorieCredit}
            onAddWorkout={handleAddWorkout}
            onUpdateWorkout={handleUpdateWorkout}
            onRemoveWorkout={handleRemoveWorkout}
            onFeedback={(title, message, mode) => showBanner(title, message, mode ?? 'info')}
          />
        )}

        {activeTab === 'weight' && (
          <WeightTab
            weightLogs={appState.weightLogs}
            bodyMeasurements={appState.bodyMeasurements}
            days={appState.days}
            todayISO={todayISO}
            targets={targets}
            profile={appState.profile}
            supplements={appState.supplements}
            achievements={achievements}
            heightCm={appState.profile.height}
            targetWeight={appState.profile.targetWeight}
            workoutCalorieCredit={Boolean(appState.profile.workoutCalorieCredit)}
            cloudConnected={Boolean(cloudAccountInfo)}
            photosRefreshNonce={photosRefreshNonce}
            focusSectionSignal={evolucaoFocusSignal}
            onSyncPhotoUpload={handleSyncPhotoUpload}
            onSyncPhotoDelete={handleSyncPhotoDelete}
            onUpdateTargetWeight={handleUpdateTargetWeight}
            onAddWeightLog={handleAddWeightLog}
            onEditWeightLog={handleEditWeightLog}
            onDeleteWeightLog={handleDeleteWeightLog}
            onAddBodyMeasurement={handleAddBodyMeasurement}
            onDeleteBodyMeasurement={handleDeleteBodyMeasurement}
            onToggleWorkoutCalorieCredit={handleToggleWorkoutCalorieCredit}
            onAddWorkout={handleAddWorkout}
            onUpdateWorkout={handleUpdateWorkout}
            onRemoveWorkout={handleRemoveWorkout}
            onOpenDay={(isoDate) => {
              handleChangeDate(isoDate);
              setActiveTab('dashboard');
            }}
            onFeedback={(title, message, mode) => showBanner(title, message, mode ?? 'success')}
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
            cloudSyncStatus={cloudSyncStatus}
            cloudSyncError={cloudSyncError}
            cloudLastSyncedLabel={cloudLastSyncedLabel}
            cloudAuthBusy={cloudAuthBusy}
            onGoogleSignIn={handleGoogleSignIn}
            onGoogleSignOut={handleGoogleSignOut}
            onForceCloudSync={handleForceCloudSync}
            onSaveProfile={handleSaveProfile}
            onExportBackup={handleExportBackup}
            onImportBackupJson={handleImportBackupJson}
            autoBackupEnabled={autoBackupConfig.enabled}
            lastAutoBackupAt={autoBackupConfig.lastSavedAt}
            onToggleAutoBackup={handleToggleAutoBackup}
            onDownloadAutoBackup={handleDownloadAutoBackup}
            onRestoreAutoBackup={handleRestoreAutoBackup}
            onOpenAchievements={() => {
              setActiveTab('weight');
              setEvolucaoFocusSignal({ section: 'achievements', nonce: Date.now() });
            }}
            onRequestResetAll={handleRequestResetAll}
            onFeedback={(title, message, mode) => showBanner(title, message, mode ?? 'info')}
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
