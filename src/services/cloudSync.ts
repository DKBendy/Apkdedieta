import { SocialLogin } from '@capgo/capacitor-social-login';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  GOOGLE_WEB_CLIENT_ID,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isQuotaExceededError,
} from '../firebase';
import type {
  AppState,
  BiologicalSex,
  BodyMeasurementLog,
  DayData,
  FastingState,
  FavoriteMeal,
  FoodCatalogItem,
  FoodUnit,
  GoalKey,
  LoggedFoodItem,
  MealCategory,
  ProgressPhotoEntry,
  ProgressPhotoPose,
  ShoppingCategory,
  ShoppingListItem,
  SupplementItem,
  UserProfile,
  WaterPreset,
  WeekdayIndex,
  WeeklyPlanItem,
  WeightLog,
  WorkoutCategory,
  WorkoutLog,
} from '../types/nutriflow';
import {
  DEFAULT_WATER_PRESETS,
  getTodayISO,
  normalizeParsedAppState,
  normalizeSearchText,
} from '../utils/calculations';
import {
  COLLECTION_KEYS,
  type CloudTimestamps,
  type CollectionKey,
  DAY_FIELD_KEYS,
  type DayFieldKey,
  type SyncMetaState,
  USER_FIELD_KEYS,
  type UserFieldKey,
  cloneSyncMeta,
  computeSyncDigest,
  createEmptyCloudTimestamps,
  createEmptyDayMeta,
  getOrCreateDayMeta,
  markFieldMetaConfirmedByWrite,
  normalizeDayFieldValue,
  readFirestoreTimestampMs,
  recordCloudTimestampAccepted,
} from '../utils/syncMeta';
import { isRunningInCapacitorNative } from '../utils/notifications';
import { listProgressPhotos, upsertProgressPhotoList } from '../utils/progressPhotosDb';

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_GOALS = new Set<GoalKey>([
  'lose_light',
  'lose_intense',
  'maintain',
  'recomp',
  'gain',
]);
const VALID_MEALS = new Set<MealCategory>([
  'Café da Manhã',
  'Almoço',
  'Jantar',
  'Lanches',
]);
const VALID_UNITS = new Set<FoodUnit>(['g', 'un', 'ml']);
const VALID_WORKOUT_CATEGORIES = new Set<WorkoutCategory>([
  'musculacao',
  'corrida',
  'caminhada',
  'ciclismo',
  'hiit',
  'futebol',
  'natacao',
  'outro',
]);
const VALID_SHOPPING_CATEGORIES = new Set<ShoppingCategory>([
  'proteinas',
  'carbos',
  'frutas_legumes',
  'laticinios',
  'outros',
]);

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (Array.isArray(value)) {
    const cleaned = value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item));
    return cleaned as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

export function formatFriendlyCloudError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message || '')
        : String(error ?? '')
  ).toLowerCase();

  if (isQuotaExceededError(error)) {
    return 'A cota diária gratuita do Firestore foi atingida hoje. Seus dados continuam salvos localmente.';
  }
  if (
    code.includes('unavailable') ||
    code.includes('network') ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout')
  ) {
    return 'Sem conexão estável com a nuvem no momento. Seus registros locais continuam salvos e serão sincronizados quando a internet voltar.';
  }
  if (code.includes('unauthenticated') || msg.includes('unauthenticated')) {
    return 'Sua sessão Google precisa ser renovada. Entre novamente na aba Perfil se quiser retomar a nuvem.';
  }
  if (code.includes('permission-denied') || msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
    return 'Um registro não pôde ser gravado na nuvem por validação de segurança. Os demais dados e sua cópia local permanecem protegidos.';
  }
  return 'Não foi possível concluir a sincronização com a nuvem agora. Seus registros continuam salvos neste dispositivo.';
}

const uidWriteQueues = new Map<string, Promise<unknown>>();

function enqueueUidWrite<T>(uid: string, task: () => Promise<T>): Promise<T> {
  const previous = uidWriteQueues.get(uid) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  const cleanup = next.then(
    () => undefined,
    () => undefined,
  );
  uidWriteQueues.set(uid, cleanup);
  return next;
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  if (cleaned && VALID_ID_RE.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

function sanitizeIsoDate(raw: unknown): string {
  if (typeof raw === 'string' && ISO_DATE_RE.test(raw)) {
    return raw;
  }
  return getTodayISO();
}

function sanitizeProfileForCloud(profile: UserProfile): Record<string, unknown> {
  const sex: BiologicalSex = profile.sex === 'female' ? 'female' : 'male';
  const goal: GoalKey = VALID_GOALS.has(profile.goal) ? profile.goal : 'maintain';
  const result: Record<string, unknown> = {
    name: String(profile.name || '').trim().slice(0, 80),
    sex,
    age: Math.round(clampNum(profile.age, 25, 10, 120)),
    weight: Math.round(clampNum(profile.weight, 70, 20, 400) * 10) / 10,
    height: Math.round(clampNum(profile.height, 170, 80, 260)),
    activity: clampNum(profile.activity, 1.55, 1.0, 2.5),
    goal,
    waterTarget: Math.round(clampNum(profile.waterTarget, 2450, 300, 15000)),
    workoutCalorieCredit: Boolean(profile.workoutCalorieCredit),
    manualTargetsEnabled: Boolean(profile.manualTargetsEnabled),
  };
  const targetWeight = Number(profile.targetWeight);
  if (Number.isFinite(targetWeight) && targetWeight >= 20 && targetWeight <= 400) {
    result.targetWeight = Math.round(targetWeight * 10) / 10;
  }
  const manualCalories = Number(profile.manualCalories);
  if (Number.isFinite(manualCalories) && manualCalories >= 600 && manualCalories <= 12000) {
    result.manualCalories = Math.round(manualCalories);
  }
  const manualProtein = Number(profile.manualProtein);
  if (Number.isFinite(manualProtein) && manualProtein >= 20 && manualProtein <= 600) {
    result.manualProtein = Math.round(manualProtein);
  }
  const manualCarbs = Number(profile.manualCarbs);
  if (Number.isFinite(manualCarbs) && manualCarbs >= 0 && manualCarbs <= 1200) {
    result.manualCarbs = Math.round(manualCarbs);
  }
  const manualFat = Number(profile.manualFat);
  if (Number.isFinite(manualFat) && manualFat >= 10 && manualFat <= 500) {
    result.manualFat = Math.round(manualFat);
  }
  return result;
}

function sanitizeFastingForCloud(fasting?: FastingState): Record<string, unknown> {
  return {
    isFasting: Boolean(fasting?.isFasting),
    protocolHours: Math.round(clampNum(fasting?.protocolHours, 16, 8, 36)),
    startedAt: Math.round(clampNum(fasting?.startedAt, 0, 0, 4102444800000)),
    lastCompletedMinutes: Math.round(clampNum(fasting?.lastCompletedMinutes, 0, 0, 10000)),
    lastCompletedAt: Math.round(clampNum(fasting?.lastCompletedAt, 0, 0, 4102444800000)),
  };
}

function sanitizeReminderForCloud(reminder: AppState['reminder']): Record<string, unknown> {
  return {
    enabled: Boolean(reminder.enabled),
    intervalMinutes: Math.round(clampNum(reminder.intervalMinutes, 60, 1, 1440)),
    quietHoursEnabled: Boolean(reminder.quietHoursEnabled),
    startHour: Math.round(clampNum(reminder.startHour, 7, 0, 23)),
    endHour: Math.round(clampNum(reminder.endHour, 22, 0, 23)),
  };
}

function sanitizeWaterPresetsForCloud(presets: WaterPreset[]): WaterPreset[] {
  const source = Array.isArray(presets) && presets.length > 0 ? presets : DEFAULT_WATER_PRESETS;
  const cleaned = source.slice(0, 5).map((p, idx) => {
    const ml = Math.round(clampNum(p?.ml, DEFAULT_WATER_PRESETS[idx]?.ml || 200, 50, 3000));
    const label = String(p?.label || `${ml}ml`).trim().slice(0, 30) || `${ml}ml`;
    return { ml, label };
  });
  return cleaned.length > 0 ? cleaned : DEFAULT_WATER_PRESETS.map((p) => ({ ...p }));
}

function sanitizeSupplementsForCloud(supplements: SupplementItem[]): SupplementItem[] {
  if (!Array.isArray(supplements)) return [];
  return supplements
    .slice(0, 30)
    .filter((s) => s && typeof s.name === 'string' && s.name.trim().length > 0)
    .map((s, idx) => {
      const base: SupplementItem = {
        id: sanitizeFirestoreId(s.id || `sup_${idx}`, `sup_${idx}`),
        name: s.name.trim().slice(0, 60),
        dose: String(s.dose || '').trim().slice(0, 40),
      };
      const timeHint = typeof s.timeHint === 'string' ? s.timeHint.trim().slice(0, 30) : '';
      if (timeHint) {
        base.timeHint = timeHint;
      }
      return base;
    });
}

function sanitizeLoggedFood(item: LoggedFoodItem, idx: number): LoggedFoodItem | null {
  const name = String(item?.name || '').trim().slice(0, 140);
  if (!name) return null;
  const cleaned: LoggedFoodItem = {
    id: String(item.id || `food_${idx}`).slice(0, 128) || `food_${idx}`,
    meal: VALID_MEALS.has(item.meal) ? item.meal : 'Lanches',
    name,
    quantity: clampNum(item.quantity, 1, 0.01, 10000),
    unit: VALID_UNITS.has(item.unit) ? item.unit : 'g',
    calories: clampNum(item.calories, 0, 0, 20000),
    protein: clampNum(item.protein, 0, 0, 2000),
    carbs: clampNum(item.carbs, 0, 0, 2000),
    fat: clampNum(item.fat, 0, 0, 2000),
  };
  if (typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time.trim())) {
    cleaned.time = item.time.trim();
  }
  return cleaned;
}

function sanitizeWorkout(w: WorkoutLog, idx: number): WorkoutLog | null {
  const name = String(w?.name || '').trim().slice(0, 80);
  if (!name) return null;
  return {
    id: sanitizeFirestoreId(w.id || `wkt_${idx}`, `wkt_${idx}`),
    name,
    category: VALID_WORKOUT_CATEGORIES.has(w.category) ? w.category : 'outro',
    durationMin: Math.round(clampNum(w.durationMin, 30, 1, 600)),
    caloriesBurned: Math.round(clampNum(w.caloriesBurned, 0, 0, 5000)),
  };
}

function buildDayFieldValues(day: DayData): {
  water: number;
  foods: LoggedFoodItem[];
  takenSupplements: string[];
  workouts: WorkoutLog[];
} {
  const foods = (Array.isArray(day.foods) ? day.foods : [])
    .slice(0, 120)
    .map((item, idx) => sanitizeLoggedFood(item, idx))
    .filter((item): item is LoggedFoodItem => Boolean(item));
  const takenSupplements = Array.from(
    new Set(
      (Array.isArray(day.takenSupplements) ? day.takenSupplements : [])
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .slice(0, 30)
        .map((id, idx) => sanitizeFirestoreId(id, `sup_${idx}`)),
    ),
  );
  const workouts = (Array.isArray(day.workouts) ? day.workouts : [])
    .slice(0, 20)
    .map((w, idx) => sanitizeWorkout(w, idx))
    .filter((w): w is WorkoutLog => Boolean(w));

  return {
    water: Math.round(clampNum(day.water, 0, 0, 50000)),
    foods,
    takenSupplements,
    workouts,
  };
}

function buildDayMutablePayload(uid: string, dateId: string, day: DayData): Record<string, unknown> {
  const fields = buildDayFieldValues(day);
  return {
    ownerId: uid,
    date: dateId,
    water: fields.water,
    foods: fields.foods,
    takenSupplements: fields.takenSupplements,
    workouts: fields.workouts,
    updatedAt: serverTimestamp(),
  };
}

function buildWeightDocEntries(
  weightLogs: WeightLog[],
): Array<{ docId: string; log: WeightLog; sortOrder: number }> {
  const countsByDate: Record<string, number> = {};
  return weightLogs.map((entry, idx) => {
    const safeDate = sanitizeIsoDate(entry.date);
    const seq = countsByDate[safeDate] ?? 0;
    countsByDate[safeDate] = seq + 1;
    const docId = `w_${safeDate}_${seq}`;
    return {
      docId,
      log: {
        date: safeDate,
        weight: Math.round(clampNum(entry.weight, 70, 20, 400) * 10) / 10,
        note: String(entry.note || '').trim().slice(0, 160),
      },
      sortOrder: Math.min(100000, idx),
    };
  });
}

function buildCustomFoodPayload(uid: string, foodId: string, food: FoodCatalogItem): Record<string, unknown> {
  const quickList = (Array.isArray(food.quick) ? food.quick : [100])
    .map((q) => clampNum(q, 100, 0.1, 10000))
    .slice(0, 6);
  const keywords = (Array.isArray(food.keywords) ? food.keywords : [])
    .map((k) => String(k || '').trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 12);

  return {
    ownerId: uid,
    id: foodId,
    name: String(food.name || 'Alimento').trim().slice(0, 120) || 'Alimento',
    unit: VALID_UNITS.has(food.unit) ? food.unit : 'g',
    step: clampNum(food.step, 10, 0.1, 5000),
    quick: quickList.length > 0 ? quickList : [100],
    calPer100: clampNum(food.calPer100, 0, 0, 2000),
    protPer100: clampNum(food.protPer100, 0, 0, 500),
    carbPer100: clampNum(food.carbPer100, 0, 0, 500),
    fatPer100: clampNum(food.fatPer100, 0, 0, 500),
    keywords,
    updatedAt: serverTimestamp(),
  };
}

function buildFavoriteMealPayload(
  uid: string,
  mealId: string,
  fav: FavoriteMeal,
): Record<string, unknown> | null {
  const items = (Array.isArray(fav.items) ? fav.items : [])
    .slice(0, 40)
    .map((item) => {
      const name = String(item?.name || '').trim().slice(0, 140);
      if (!name) return null;
      return {
        name,
        quantity: clampNum(item.quantity, 1, 0.01, 10000),
        unit: VALID_UNITS.has(item.unit) ? item.unit : 'g',
        calories: clampNum(item.calories, 0, 0, 20000),
        protein: clampNum(item.protein, 0, 0, 2000),
        carbs: clampNum(item.carbs, 0, 0, 2000),
        fat: clampNum(item.fat, 0, 0, 2000),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  if (items.length === 0) return null;

  return {
    ownerId: uid,
    id: mealId,
    name: String(fav.name || 'Refeição Favorita').trim().slice(0, 100) || 'Refeição Favorita',
    defaultMeal: VALID_MEALS.has(fav.defaultMeal) ? fav.defaultMeal : 'Almoço',
    items,
    updatedAt: serverTimestamp(),
  };
}

function buildUserDocPayload(user: User, state: AppState, includeCreatedAt: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    email: String(user.email || '').slice(0, 254),
    displayName: String(user.displayName || state.profile.name || '').slice(0, 100),
    photoURL: String(user.photoURL || '').slice(0, 2048),
    onboardingCompleted: Boolean(state.onboardingCompleted),
    selectedDate: sanitizeIsoDate(state.selectedDate),
    profile: sanitizeProfileForCloud(state.profile),
    reminder: sanitizeReminderForCloud(state.reminder),
    fasting: sanitizeFastingForCloud(state.fasting),
    waterPresets: sanitizeWaterPresetsForCloud(state.waterPresets),
    supplements: sanitizeSupplementsForCloud(state.supplements),
    updatedAt: serverTimestamp(),
  };

  if (includeCreatedAt) {
    payload.uid = user.uid;
    payload.createdAt = serverTimestamp();
  }

  return payload;
}

function buildTargetedUserUpdatePayload(
  state: AppState,
  fields: UserFieldKey[],
): Record<string, unknown> {
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  for (const field of fields) {
    if (field === 'onboardingCompleted') {
      patch.onboardingCompleted = Boolean(state.onboardingCompleted);
    } else if (field === 'selectedDate') {
      patch.selectedDate = sanitizeIsoDate(state.selectedDate);
    } else if (field === 'profile') {
      patch.profile = sanitizeProfileForCloud(state.profile);
    } else if (field === 'reminder') {
      patch.reminder = sanitizeReminderForCloud(state.reminder);
    } else if (field === 'fasting') {
      patch.fasting = sanitizeFastingForCloud(state.fasting);
    } else if (field === 'waterPresets') {
      patch.waterPresets = sanitizeWaterPresetsForCloud(state.waterPresets);
    } else if (field === 'supplements') {
      patch.supplements = sanitizeSupplementsForCloud(state.supplements);
    }
  }
  return patch;
}

function sanitizeOptCm(val: unknown): number | undefined {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 15 || n > 280) return undefined;
  return Math.round(n * 10) / 10;
}

function buildBodyMeasurementPayload(
  uid: string,
  entryId: string,
  entry: BodyMeasurementLog,
): Record<string, unknown> | null {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id: entryId,
    date: sanitizeIsoDate(entry.date),
    note: String(entry.note || '').trim().slice(0, 160),
    updatedAt: serverTimestamp(),
  };

  let count = 0;
  const fields = ['waistCm', 'abdomenCm', 'hipCm', 'chestCm', 'armCm', 'thighCm'] as const;
  for (const field of fields) {
    const val = sanitizeOptCm(entry[field]);
    if (val !== undefined) {
      payload[field] = val;
      count += 1;
    }
  }
  if (count === 0) return null;
  return payload;
}

function buildShoppingItemPayload(
  uid: string,
  itemId: string,
  item: ShoppingListItem,
): Record<string, unknown> | null {
  const name = String(item.name || '').trim().slice(0, 100);
  if (!name) return null;
  return {
    ownerId: uid,
    id: itemId,
    name,
    quantityHint: String(item.quantityHint || '').trim().slice(0, 40),
    category: VALID_SHOPPING_CATEGORIES.has(item.category) ? item.category : 'outros',
    checked: Boolean(item.checked),
    source: item.source === 'manual' ? 'manual' : 'auto',
    updatedAt: serverTimestamp(),
  };
}

function buildWeeklyPlanItemPayload(
  uid: string,
  itemId: string,
  item: WeeklyPlanItem,
): Record<string, unknown> | null {
  const name = String(item.name || '').trim().slice(0, 140);
  if (!name) return null;
  const dayNum = Math.round(clampNum(item.dayOfWeek, 1, 0, 6)) as WeekdayIndex;
  return {
    ownerId: uid,
    id: itemId,
    dayOfWeek: dayNum,
    meal: VALID_MEALS.has(item.meal) ? item.meal : 'Almoço',
    name,
    quantity: clampNum(item.quantity, 100, 0.01, 10000),
    unit: VALID_UNITS.has(item.unit) ? item.unit : 'g',
    calories: clampNum(item.calories, 0, 0, 20000),
    protein: clampNum(item.protein, 0, 0, 2000),
    carbs: clampNum(item.carbs, 0, 0, 2000),
    fat: clampNum(item.fat, 0, 0, 2000),
    updatedAt: serverTimestamp(),
  };
}

export interface CloudKnownDocs {
  userExists: boolean;
  days: Set<string>;
  weightLogs: Set<string>;
  bodyMeasurements: Set<string>;
  customFoods: Set<string>;
  favoriteMeals: Set<string>;
  shoppingItems: Set<string>;
  weeklyPlanItems: Set<string>;
}

export function createEmptyKnownDocs(): CloudKnownDocs {
  return {
    userExists: false,
    days: new Set<string>(),
    weightLogs: new Set<string>(),
    bodyMeasurements: new Set<string>(),
    customFoods: new Set<string>(),
    favoriteMeals: new Set<string>(),
    shoppingItems: new Set<string>(),
    weeklyPlanItems: new Set<string>(),
  };
}

export interface SignInGoogleResult {
  user?: User;
  cancelled?: boolean;
  errorMessage?: string;
}

let socialLoginInitialized = false;

async function ensureNativeGoogleLoginInitialized(): Promise<void> {
  if (socialLoginInitialized) return;
  await SocialLogin.initialize({
    google: {
      webClientId: GOOGLE_WEB_CLIENT_ID,
      mode: 'online',
      skipAuthOnlyAuthorizationAfterSignIn: true,
    },
  });
  socialLoginInitialized = true;
}

export async function signInWithGoogleAccount(): Promise<SignInGoogleResult> {
  if (isRunningInCapacitorNative()) {
    if (!GOOGLE_WEB_CLIENT_ID) {
      return {
        errorMessage:
          'ID de cliente Web do Google não configurado no aplicativo.',
      };
    }

    try {
      await ensureNativeGoogleLoginInitialized();
      const response = await SocialLogin.login({
        provider: 'google',
        options: {},
      });

      const idToken =
        response.provider === 'google' &&
        'idToken' in response.result &&
        typeof response.result.idToken === 'string'
          ? response.result.idToken
          : null;

      if (!idToken) {
        return {
          errorMessage:
            'O Google não retornou um token de identificação válido. Confira se o app Android e a chave SHA-1 estão cadastrados no Firebase Console.',
        };
      }

      const credential = GoogleAuthProvider.credential(idToken);
      const userCredential = await signInWithCredential(auth, credential);

      if (!userCredential.user.emailVerified) {
        await SocialLogin.logout({ provider: 'google' }).catch(() => {});
        await signOut(auth).catch(() => {});
        return {
          errorMessage: 'Sua conta Google precisa estar com o e-mail verificado para sincronizar.',
        };
      }

      return { user: userCredential.user };
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '').toLowerCase()
          : '';
      const rawMessage = (
        error instanceof Error
          ? error.message
          : typeof error === 'object' && error !== null && 'message' in error
            ? String((error as { message?: unknown }).message || '')
            : String(error ?? '')
      ).toLowerCase();

      if (
        rawMessage.includes('cancel') ||
        rawMessage.includes('dismiss') ||
        code.includes('cancel')
      ) {
        return { cancelled: true };
      }

      if (
        rawMessage.includes('28444') ||
        rawMessage.includes('developer console') ||
        rawMessage.includes('developer_error') ||
        rawMessage.includes('10:') ||
        rawMessage.includes('sha') ||
        rawMessage.includes('nocredential') ||
        rawMessage.includes('no credentials available') ||
        rawMessage.includes('cannot find a matching credential') ||
        rawMessage.includes('reauth')
      ) {
        return {
          errorMessage:
            'Login com Google no APK aguarda o cadastro do app Android (com.nutriflow.app) e da chave SHA-1 no Firebase Console, ou não há conta Google disponível neste aparelho.',
        };
      }

      if (
        code === 'auth/network-request-failed' ||
        rawMessage.includes('network') ||
        rawMessage.includes('timeout')
      ) {
        return {
          errorMessage: 'Sem conexão com a internet para autenticar com o Google.',
        };
      }

      if (code === 'auth/account-exists-with-different-credential') {
        return {
          errorMessage:
            'Este e-mail já possui outro método de acesso vinculado.',
        };
      }

      return {
        errorMessage:
          'Não foi possível concluir o login com Google no APK neste momento. Tente novamente em instantes.',
      };
    }
  }

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    if (!credential.user.emailVerified) {
      await signOut(auth).catch(() => {});
      return {
        errorMessage: 'Sua conta Google precisa estar com o e-mail verificado para sincronizar.',
      };
    }
    return { user: credential.user };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { cancelled: true };
    }
    if (code === 'auth/popup-blocked') {
      return {
        errorMessage:
          'O navegador bloqueou a janela de login do Google. Libere os pop-ups deste site e tente novamente.',
      };
    }
    if (
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported'
    ) {
      return {
        errorMessage:
          'O login por pop-up do Google não é suportado neste ambiente.',
      };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        errorMessage:
          'Domínio ainda não autorizado no Firebase Authentication. Adicione este domínio em Authentication > Settings > Authorized domains.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        errorMessage: 'Sem conexão com a internet para autenticar com o Google.',
      };
    }
    return {
      errorMessage:
        'Não foi possível concluir o login com Google neste momento. Seus registros locais continuam intactos.',
    };
  }
}

export async function signOutGoogleAccount(): Promise<void> {
  if (isRunningInCapacitorNative() && socialLoginInitialized) {
    await SocialLogin.logout({ provider: 'google' }).catch(() => {});
  }
  await signOut(auth);
}

export function subscribeToAuthState(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

function mergeAppStates(cloud: AppState, local: AppState): AppState {
  const mergedDays: Record<string, DayData> = { ...cloud.days };

  for (const [iso, localDay] of Object.entries(local.days)) {
    if (!ISO_DATE_RE.test(iso) || !localDay) continue;
    const hasLocalMeaningful =
      (Number(localDay.water) || 0) > 0 ||
      (localDay.foods?.length || 0) > 0 ||
      (localDay.takenSupplements?.length || 0) > 0 ||
      (localDay.workouts?.length || 0) > 0;
    const cloudDay = mergedDays[iso];
    if (!cloudDay) {
      if (hasLocalMeaningful) {
        mergedDays[iso] = localDay;
      }
      continue;
    }

    const foodMap = new Map<string, LoggedFoodItem>();
    (cloudDay.foods || []).forEach((f) => foodMap.set(f.id, f));
    (localDay.foods || []).forEach((f) => {
      if (!foodMap.has(f.id)) foodMap.set(f.id, f);
    });

    const workoutMap = new Map<string, WorkoutLog>();
    (cloudDay.workouts || []).forEach((w) => workoutMap.set(w.id, w));
    (localDay.workouts || []).forEach((w) => {
      if (!workoutMap.has(w.id)) workoutMap.set(w.id, w);
    });

    const supSet = new Set<string>([
      ...(cloudDay.takenSupplements || []),
      ...(localDay.takenSupplements || []),
    ]);

    mergedDays[iso] = {
      water: Math.max(Number(cloudDay.water) || 0, Number(localDay.water) || 0),
      foods: Array.from(foodMap.values()),
      takenSupplements: Array.from(supSet),
      workouts: Array.from(workoutMap.values()),
    };
  }

  const customFoodMap = new Map<string, FoodCatalogItem>();
  cloud.customFoods.forEach((f) => customFoodMap.set(normalizeSearchText(f.name), f));
  local.customFoods.forEach((f) => {
    const key = normalizeSearchText(f.name);
    if (!customFoodMap.has(key)) customFoodMap.set(key, f);
  });

  const favMap = new Map<string, FavoriteMeal>();
  cloud.favoriteMeals.forEach((m) => favMap.set(m.id, m));
  local.favoriteMeals.forEach((m) => {
    if (!favMap.has(m.id)) favMap.set(m.id, m);
  });

  const weeklyPlanMap = new Map<string, WeeklyPlanItem>();
  (cloud.weeklyPlan || []).forEach((w) => weeklyPlanMap.set(w.id, w));
  (local.weeklyPlan || []).forEach((w) => {
    if (!weeklyPlanMap.has(w.id)) weeklyPlanMap.set(w.id, w);
  });

  const weightSig = new Set<string>();
  const combinedWeights: WeightLog[] = [];
  for (const w of [...cloud.weightLogs, ...local.weightLogs]) {
    const key = `${w.date}|${Number(w.weight).toFixed(1)}|${w.note.trim()}`;
    if (!weightSig.has(key)) {
      weightSig.add(key);
      combinedWeights.push(w);
    }
  }
  combinedWeights.sort((a, b) => a.date.localeCompare(b.date));

  const supplementMap = new Map<string, SupplementItem>();
  cloud.supplements.forEach((s) => supplementMap.set(s.id, s));
  local.supplements.forEach((s) => {
    if (!supplementMap.has(s.id)) supplementMap.set(s.id, s);
  });

  const measurementMap = new Map<string, BodyMeasurementLog>();
  cloud.bodyMeasurements.forEach((m) => measurementMap.set(m.id, m));
  local.bodyMeasurements.forEach((m) => {
    if (!measurementMap.has(m.id)) measurementMap.set(m.id, m);
  });

  const shoppingMap = new Map<string, ShoppingListItem>();
  cloud.shoppingList.forEach((s) => shoppingMap.set(normalizeSearchText(s.name), s));
  local.shoppingList.forEach((s) => {
    const key = normalizeSearchText(s.name);
    if (!shoppingMap.has(key)) shoppingMap.set(key, s);
  });

  const useCloudProfile = cloud.onboardingCompleted || !local.onboardingCompleted;

  return normalizeParsedAppState({
    onboardingCompleted: cloud.onboardingCompleted || local.onboardingCompleted,
    profile: useCloudProfile ? cloud.profile : local.profile,
    reminder: useCloudProfile ? cloud.reminder : local.reminder,
    fasting: cloud.fasting?.startedAt ? cloud.fasting : local.fasting,
    selectedDate: useCloudProfile ? cloud.selectedDate : local.selectedDate,
    waterPresets:
      useCloudProfile && cloud.waterPresets.length > 0
        ? cloud.waterPresets
        : local.waterPresets,
    supplements: Array.from(supplementMap.values()),
    days: mergedDays,
    weightLogs: combinedWeights,
    bodyMeasurements: Array.from(measurementMap.values()),
    customFoods: Array.from(customFoodMap.values()),
    favoriteMeals: Array.from(favMap.values()),
    weeklyPlan: Array.from(weeklyPlanMap.values()),
    shoppingList: Array.from(shoppingMap.values()),
  });
}

export interface CloudSyncOutcome {
  syncedCount: number;
  failedPaths: string[];
  quotaExceeded: boolean;
  errorMessage: string | null;
}

function getFirebaseErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code || '').toLowerCase()
    : '';
}

async function upsertFirestoreDocSafe(
  ref: ReturnType<typeof doc>,
  mutablePayload: Record<string, unknown>,
  knownSet: Set<string>,
  docId: string,
): Promise<void> {
  const cleanMutable = stripUndefinedDeep(mutablePayload);

  if (knownSet.has(docId)) {
    try {
      await updateDoc(ref, cleanMutable);
      return;
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (code.includes('not-found')) {
        await setDoc(ref, stripUndefinedDeep({ ...cleanMutable, createdAt: serverTimestamp() }));
        knownSet.add(docId);
        return;
      }
      throw error;
    }
  }

  const snap = await getDoc(ref);
  if (snap.exists()) {
    knownSet.add(docId);
    await updateDoc(ref, cleanMutable);
    return;
  }

  try {
    await setDoc(ref, stripUndefinedDeep({ ...cleanMutable, createdAt: serverTimestamp() }));
    knownSet.add(docId);
  } catch (error) {
    const code = getFirebaseErrorCode(error);
    if (code.includes('already-exists') || code.includes('permission-denied')) {
      const retrySnap = await getDoc(ref).catch(() => null);
      if (retrySnap?.exists()) {
        knownSet.add(docId);
        await updateDoc(ref, cleanMutable);
        return;
      }
    }
    throw error;
  }
}

async function upsertDayFieldsSafe(
  ref: ReturnType<typeof doc>,
  uid: string,
  dateId: string,
  day: DayData,
  changedFields: DayFieldKey[],
  knownSet: Set<string>,
): Promise<void> {
  const cleanFull = stripUndefinedDeep(buildDayMutablePayload(uid, dateId, day));
  const fieldValues = buildDayFieldValues(day);
  const targetedPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  for (const field of changedFields) {
    targetedPatch[field] = fieldValues[field];
  }
  const cleanPatch = stripUndefinedDeep(
    changedFields.length > 0 && changedFields.length < DAY_FIELD_KEYS.length
      ? targetedPatch
      : cleanFull,
  );

  if (knownSet.has(dateId)) {
    try {
      await updateDoc(ref, cleanPatch);
      return;
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (code.includes('not-found')) {
        await setDoc(ref, stripUndefinedDeep({ ...cleanFull, createdAt: serverTimestamp() }));
        knownSet.add(dateId);
        return;
      }
      if (code.includes('permission-denied') && cleanPatch !== cleanFull) {
        // Fallback para reparar documento legado com campo irmão inválido
        await updateDoc(ref, cleanFull);
        return;
      }
      throw error;
    }
  }

  const snap = await getDoc(ref);
  if (snap.exists()) {
    knownSet.add(dateId);
    try {
      await updateDoc(ref, cleanPatch);
      return;
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (code.includes('permission-denied') && cleanPatch !== cleanFull) {
        await updateDoc(ref, cleanFull);
        return;
      }
      throw error;
    }
  }

  try {
    await setDoc(ref, stripUndefinedDeep({ ...cleanFull, createdAt: serverTimestamp() }));
    knownSet.add(dateId);
  } catch (error) {
    const code = getFirebaseErrorCode(error);
    if (code.includes('already-exists') || code.includes('permission-denied')) {
      const retrySnap = await getDoc(ref).catch(() => null);
      if (retrySnap?.exists()) {
        knownSet.add(dateId);
        await updateDoc(ref, cleanFull);
        return;
      }
    }
    throw error;
  }
}

async function upsertUserDocSafe(
  user: User,
  state: AppState,
  knownDocs: CloudKnownDocs,
  changedFields: UserFieldKey[],
): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const fullUpdate = stripUndefinedDeep(buildUserDocPayload(user, state, false));
  const patchUpdate =
    changedFields.length > 0 && changedFields.length < USER_FIELD_KEYS.length
      ? stripUndefinedDeep(buildTargetedUserUpdatePayload(state, changedFields))
      : fullUpdate;

  if (knownDocs.userExists) {
    try {
      await updateDoc(userRef, patchUpdate);
      return;
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (code.includes('not-found')) {
        await setDoc(userRef, stripUndefinedDeep(buildUserDocPayload(user, state, true)));
        knownDocs.userExists = true;
        return;
      }
      if (code.includes('permission-denied') && patchUpdate !== fullUpdate) {
        await updateDoc(userRef, fullUpdate);
        return;
      }
      throw error;
    }
  }

  const snap = await getDoc(userRef);
  if (snap.exists()) {
    knownDocs.userExists = true;
    try {
      await updateDoc(userRef, patchUpdate);
      return;
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (code.includes('permission-denied') && patchUpdate !== fullUpdate) {
        await updateDoc(userRef, fullUpdate);
        return;
      }
      throw error;
    }
  }

  await setDoc(userRef, stripUndefinedDeep(buildUserDocPayload(user, state, true)));
  knownDocs.userExists = true;
}

export interface SyncMetaCommitCallbacks {
  onCommitUserField?: (
    field: UserFieldKey,
    writtenVersion: number,
    writtenDigest: string,
    previousServerMs: number,
  ) => void;
  onCommitDayField?: (
    dateId: string,
    field: DayFieldKey,
    writtenVersion: number,
    writtenDigest: string,
    previousServerMs: number,
  ) => void;
  onCommitCollection?: (
    key: CollectionKey,
    writtenVersion: number,
    writtenDigest: string,
    previousServerMs: number,
  ) => void;
}

function mergeAppStatesWithMeta(
  cloud: AppState,
  cloudTimestamps: CloudTimestamps,
  local: AppState,
  localMeta: SyncMetaState,
): { mergedState: AppState; nextMeta: SyncMetaState } {
  const nextMeta = cloneSyncMeta(localMeta);
  const mergedDays: Record<string, DayData> = { ...cloud.days };
  const allDates = new Set<string>([...Object.keys(cloud.days), ...Object.keys(local.days)]);

  for (const iso of allDates) {
    if (!ISO_DATE_RE.test(iso)) continue;
    const localDay = local.days[iso];
    const cloudDay = cloud.days[iso];
    const cloudDayMs = cloudTimestamps.daysMs[iso] || 0;
    const localDayMeta = getOrCreateDayMeta(nextMeta, iso);

    if (!cloudDay && localDay) {
      const hasLocalMeaningful =
        (Number(localDay.water) || 0) > 0 ||
        (localDay.foods?.length || 0) > 0 ||
        (localDay.takenSupplements?.length || 0) > 0 ||
        (localDay.workouts?.length || 0) > 0;
      const hasDirtyField = DAY_FIELD_KEYS.some((f) => localDayMeta[f].dirty);
      if (hasLocalMeaningful || hasDirtyField) {
        mergedDays[iso] = localDay;
      }
      continue;
    }

    if (cloudDay && !localDay) {
      mergedDays[iso] = cloudDay;
      for (const field of DAY_FIELD_KEYS) {
        if (!localDayMeta[field].dirty) {
          const val = normalizeDayFieldValue(cloudDay, field);
          localDayMeta[field] = recordCloudTimestampAccepted(
            localDayMeta[field],
            cloudDayMs,
            computeSyncDigest(val),
          );
        }
      }
      continue;
    }

    if (!cloudDay || !localDay) continue;

    const mergedDay: DayData = {
      water: Math.max(0, Math.round(Number(cloudDay.water) || 0)),
      foods: Array.isArray(cloudDay.foods) ? cloudDay.foods : [],
      takenSupplements: Array.isArray(cloudDay.takenSupplements) ? cloudDay.takenSupplements : [],
      workouts: Array.isArray(cloudDay.workouts) ? cloudDay.workouts : [],
    };

    for (const field of DAY_FIELD_KEYS) {
      const fieldMeta = localDayMeta[field];
      const localVal = normalizeDayFieldValue(localDay, field);
      const cloudVal = normalizeDayFieldValue(cloudDay, field);
      const cloudDigest = computeSyncDigest(cloudVal);
      const staleByExpectedMs =
        fieldMeta.minExpectedServerMs > 0 &&
        cloudDayMs < fieldMeta.minExpectedServerMs &&
        (!fieldMeta.confirmedDigest || cloudDigest !== fieldMeta.confirmedDigest);
      const localNewerWithoutServerMs =
        staleByExpectedMs ||
        (fieldMeta.serverUpdatedAtMs > 0 && cloudDayMs < fieldMeta.serverUpdatedAtMs);

      if (fieldMeta.dirty || localNewerWithoutServerMs) {
        // Alteração local pendente ou mais nova SEMPRE vence (inclusive desmarcar suplemento!)
        if (field === 'water') mergedDay.water = localVal as number;
        else if (field === 'foods') mergedDay.foods = localVal as LoggedFoodItem[];
        else if (field === 'takenSupplements') mergedDay.takenSupplements = localVal as string[];
        else mergedDay.workouts = localVal as WorkoutLog[];
        continue;
      }

      if (cloudDayMs > fieldMeta.serverUpdatedAtMs) {
        // Versão da nuvem mais nova sem pendência local -> aceita
        if (field === 'water') mergedDay.water = cloudVal as number;
        else if (field === 'foods') mergedDay.foods = cloudVal as LoggedFoodItem[];
        else if (field === 'takenSupplements') mergedDay.takenSupplements = cloudVal as string[];
        else mergedDay.workouts = cloudVal as WorkoutLog[];
        localDayMeta[field] = recordCloudTimestampAccepted(fieldMeta, cloudDayMs, cloudDigest);
        continue;
      }

      // Compatibilidade para dados legados sem updatedAt/pendência em nenhum dos lados:
      // mescla de forma não destrutiva para nunca perder registros antigos.
      if (field === 'water') {
        mergedDay.water = Math.max(Number(cloudDay.water) || 0, Number(localDay.water) || 0);
      } else if (field === 'foods') {
        const foodMap = new Map<string, LoggedFoodItem>();
        (cloudDay.foods || []).forEach((f) => foodMap.set(f.id, f));
        (localDay.foods || []).forEach((f) => {
          if (!foodMap.has(f.id)) foodMap.set(f.id, f);
        });
        mergedDay.foods = Array.from(foodMap.values());
      } else if (field === 'workouts') {
        const workoutMap = new Map<string, WorkoutLog>();
        (cloudDay.workouts || []).forEach((w) => workoutMap.set(w.id, w));
        (localDay.workouts || []).forEach((w) => {
          if (!workoutMap.has(w.id)) workoutMap.set(w.id, w);
        });
        mergedDay.workouts = Array.from(workoutMap.values());
      } else {
        const supSet = new Set<string>([
          ...(cloudDay.takenSupplements || []),
          ...(localDay.takenSupplements || []),
        ]);
        mergedDay.takenSupplements = Array.from(supSet);
      }
      if (cloudDayMs > 0) {
        localDayMeta[field] = recordCloudTimestampAccepted(fieldMeta, cloudDayMs, cloudDigest);
      }
    }

    mergedDays[iso] = mergedDay;
  }

  // Coleções com resolução por dirty/timestamp + compatibilidade legada
  const legacyMerged = mergeAppStates(cloud, local);
  const pickCollection = <K extends CollectionKey>(key: K): AppState[K] => {
    const colMeta = nextMeta.collections[key];
    const cloudMs = cloudTimestamps.collectionsMs[key] || 0;
    const cloudVal = cloud[key];
    const localVal = local[key];

    if (colMeta.dirty || (colMeta.serverUpdatedAtMs > 0 && cloudMs < colMeta.serverUpdatedAtMs)) {
      return localVal;
    }
    if (cloudMs > colMeta.serverUpdatedAtMs) {
      nextMeta.collections[key] = recordCloudTimestampAccepted(
        colMeta,
        cloudMs,
        computeSyncDigest(cloudVal),
      );
      return cloudVal;
    }
    return legacyMerged[key];
  };

  const userMs = cloudTimestamps.userMs || 0;
  const useCloudProfile = cloud.onboardingCompleted || !local.onboardingCompleted;
  const pickUserField = <K extends UserFieldKey>(key: K): AppState[K] => {
    const fMeta = nextMeta.user[key];
    const cloudVal = cloud[key];
    const localVal = local[key];

    if (fMeta.dirty || (fMeta.serverUpdatedAtMs > 0 && userMs < fMeta.serverUpdatedAtMs)) {
      return localVal;
    }
    if (userMs > fMeta.serverUpdatedAtMs) {
      nextMeta.user[key] = recordCloudTimestampAccepted(
        fMeta,
        userMs,
        computeSyncDigest(cloudVal),
      );
      return cloudVal;
    }
    if (key === 'onboardingCompleted') {
      return (cloud.onboardingCompleted || local.onboardingCompleted) as AppState[K];
    }
    if (key === 'supplements') {
      return legacyMerged.supplements as AppState[K];
    }
    if (key === 'fasting') {
      return (cloud.fasting?.startedAt ? cloud.fasting : local.fasting) as AppState[K];
    }
    if (key === 'waterPresets') {
      return (
        useCloudProfile && cloud.waterPresets.length > 0
          ? cloud.waterPresets
          : local.waterPresets
      ) as AppState[K];
    }
    return (useCloudProfile ? cloudVal : localVal) as AppState[K];
  };

  const mergedState = normalizeParsedAppState({
    onboardingCompleted: pickUserField('onboardingCompleted'),
    profile: pickUserField('profile'),
    reminder: pickUserField('reminder'),
    fasting: pickUserField('fasting'),
    selectedDate: pickUserField('selectedDate'),
    waterPresets: pickUserField('waterPresets'),
    supplements: pickUserField('supplements'),
    days: mergedDays,
    weightLogs: pickCollection('weightLogs'),
    bodyMeasurements: pickCollection('bodyMeasurements'),
    customFoods: pickCollection('customFoods'),
    favoriteMeals: pickCollection('favoriteMeals'),
    weeklyPlan: pickCollection('weeklyPlan'),
    shoppingList: pickCollection('shoppingList'),
  });

  return { mergedState, nextMeta };
}

export async function initializeCloudSessionForUser(
  user: User,
  localState: AppState,
  localSyncMeta: SyncMetaState,
): Promise<{
  mergedState: AppState;
  nextSyncMeta: SyncMetaState;
  knownDocs: CloudKnownDocs;
  hadCloudAccount: boolean;
  syncOutcome: CloudSyncOutcome;
}> {
  if (!user.emailVerified) {
    throw new Error('Sua conta Google precisa estar com o e-mail verificado para sincronizar.');
  }

  return enqueueUidWrite(user.uid, async () => {
    const uid = user.uid;
    const knownDocs = createEmptyKnownDocs();
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (error) {
      console.warn(`[NutriFlow Sync] Falha ao ler ${userPath}:`, error);
      throw new Error(formatFriendlyCloudError(error));
    }

    if (!userSnap.exists()) {
      const nextSyncMeta = cloneSyncMeta(localSyncMeta);
      const outcome = await syncStateDiffToCloudInternal(
        user,
        localState,
        null,
        knownDocs,
        nextSyncMeta,
        {
          onCommitUserField: (field, ver, digest, prevMs) => {
            nextSyncMeta.user[field] = markFieldMetaConfirmedByWrite(
              nextSyncMeta.user[field],
              ver,
              digest,
              prevMs,
            );
          },
          onCommitDayField: (dateId, field, ver, digest, prevMs) => {
            const dm = getOrCreateDayMeta(nextSyncMeta, dateId);
            dm[field] = markFieldMetaConfirmedByWrite(dm[field], ver, digest, prevMs);
          },
          onCommitCollection: (key, ver, digest, prevMs) => {
            nextSyncMeta.collections[key] = markFieldMetaConfirmedByWrite(
              nextSyncMeta.collections[key],
              ver,
              digest,
              prevMs,
            );
          },
        },
      );
      return {
        mergedState: localState,
        nextSyncMeta,
        knownDocs,
        hadCloudAccount: false,
        syncOutcome: outcome,
      };
    }

    knownDocs.userExists = true;
    const rawUserData = userSnap.data() as Partial<AppState> & { updatedAt?: unknown };
    const cloudTimestamps = createEmptyCloudTimestamps();
    cloudTimestamps.userMs = readFirestoreTimestampMs(rawUserData.updatedAt);

    const safeGetCollection = async (subcollection: string) => {
      try {
        return await getDocs(
          query(collection(db, 'users', uid, subcollection), where('ownerId', '==', uid)),
        );
      } catch (error) {
        if (isQuotaExceededError(error)) {
          throw new Error(formatFriendlyCloudError(error));
        }
        console.warn(`[NutriFlow Sync] Falha isolada ao ler users/${uid}/${subcollection}:`, error);
        return null;
      }
    };

    const [
      daysSnap,
      weightsSnap,
      measSnap,
      foodsSnap,
      favsSnap,
      shopSnap,
      weeklySnap,
    ] = await Promise.all([
      safeGetCollection('days'),
      safeGetCollection('weightLogs'),
      safeGetCollection('bodyMeasurements'),
      safeGetCollection('customFoods'),
      safeGetCollection('favoriteMeals'),
      safeGetCollection('shoppingItems'),
      safeGetCollection('weeklyPlanItems'),
    ]);

    const cloudDays: Record<string, DayData> = {};
    daysSnap?.forEach((docSnap) => {
      knownDocs.days.add(docSnap.id);
      const d = docSnap.data() as Partial<DayData> & { updatedAt?: unknown };
      cloudTimestamps.daysMs[docSnap.id] = readFirestoreTimestampMs(d.updatedAt);
      cloudDays[docSnap.id] = {
        water: Math.max(0, Number(d.water) || 0),
        foods: Array.isArray(d.foods) ? d.foods : [],
        takenSupplements: Array.isArray(d.takenSupplements) ? d.takenSupplements : [],
        workouts: Array.isArray(d.workouts) ? d.workouts : [],
      };
    });

    const weightDocs: Array<{ date: string; weight: number; note: string; sortOrder: number }> = [];
    weightsSnap?.forEach((docSnap) => {
      knownDocs.weightLogs.add(docSnap.id);
      const w = docSnap.data() as Partial<WeightLog & { sortOrder?: number; updatedAt?: unknown }>;
      cloudTimestamps.collectionsMs.weightLogs = Math.max(
        cloudTimestamps.collectionsMs.weightLogs,
        readFirestoreTimestampMs(w.updatedAt),
      );
      if (typeof w.date === 'string' && typeof w.weight === 'number') {
        weightDocs.push({
          date: w.date,
          weight: w.weight,
          note: typeof w.note === 'string' ? w.note : '',
          sortOrder: typeof w.sortOrder === 'number' ? w.sortOrder : 0,
        });
      }
    });
    weightDocs.sort((a, b) => a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder);

    const cloudMeasurements: BodyMeasurementLog[] = [];
    measSnap?.forEach((docSnap) => {
      knownDocs.bodyMeasurements.add(docSnap.id);
      const m = docSnap.data() as BodyMeasurementLog & { updatedAt?: unknown };
      cloudTimestamps.collectionsMs.bodyMeasurements = Math.max(
        cloudTimestamps.collectionsMs.bodyMeasurements,
        readFirestoreTimestampMs(m.updatedAt),
      );
      if (m && typeof m.date === 'string') {
        cloudMeasurements.push({ ...m, id: docSnap.id });
      }
    });

    const cloudCustomFoods: FoodCatalogItem[] = [];
    foodsSnap?.forEach((docSnap) => {
      knownDocs.customFoods.add(docSnap.id);
      const f = docSnap.data() as FoodCatalogItem & { updatedAt?: unknown };
      cloudTimestamps.collectionsMs.customFoods = Math.max(
        cloudTimestamps.collectionsMs.customFoods,
        readFirestoreTimestampMs(f.updatedAt),
      );
      if (f && f.name) {
        cloudCustomFoods.push(f);
      }
    });

    const cloudFavoriteMeals: FavoriteMeal[] = [];
    favsSnap?.forEach((docSnap) => {
      knownDocs.favoriteMeals.add(docSnap.id);
      const m = docSnap.data() as FavoriteMeal & { updatedAt?: unknown };
      cloudTimestamps.collectionsMs.favoriteMeals = Math.max(
        cloudTimestamps.collectionsMs.favoriteMeals,
        readFirestoreTimestampMs(m.updatedAt),
      );
      if (m && m.name && Array.isArray(m.items)) {
        cloudFavoriteMeals.push(m);
      }
    });

    const cloudShoppingItems: ShoppingListItem[] = [];
    shopSnap?.forEach((docSnap) => {
      knownDocs.shoppingItems.add(docSnap.id);
      const s = docSnap.data() as ShoppingListItem & { updatedAt?: unknown };
      cloudTimestamps.collectionsMs.shoppingList = Math.max(
        cloudTimestamps.collectionsMs.shoppingList,
        readFirestoreTimestampMs(s.updatedAt),
      );
      if (s && s.name) {
        cloudShoppingItems.push({ ...s, id: docSnap.id });
      }
    });

    const cloudWeeklyPlan: WeeklyPlanItem[] = [];
    weeklySnap?.forEach((docSnap) => {
      knownDocs.weeklyPlanItems.add(docSnap.id);
      const w = docSnap.data() as WeeklyPlanItem & { updatedAt?: unknown };
      cloudTimestamps.collectionsMs.weeklyPlan = Math.max(
        cloudTimestamps.collectionsMs.weeklyPlan,
        readFirestoreTimestampMs(w.updatedAt),
      );
      if (w && w.name) {
        cloudWeeklyPlan.push({ ...w, id: docSnap.id });
      }
    });

    const cloudState = normalizeParsedAppState({
      onboardingCompleted: rawUserData.onboardingCompleted,
      profile: rawUserData.profile,
      reminder: rawUserData.reminder,
      fasting: rawUserData.fasting,
      selectedDate: rawUserData.selectedDate,
      waterPresets: rawUserData.waterPresets,
      supplements: rawUserData.supplements,
      days: cloudDays,
      weightLogs: weightDocs.map(({ date, weight, note }) => ({ date, weight, note })),
      bodyMeasurements: cloudMeasurements,
      customFoods: cloudCustomFoods,
      favoriteMeals: cloudFavoriteMeals,
      weeklyPlan: cloudWeeklyPlan,
      shoppingList: cloudShoppingItems,
    });

    const { mergedState, nextMeta } = localState.onboardingCompleted
      ? mergeAppStatesWithMeta(cloudState, cloudTimestamps, localState, localSyncMeta)
      : { mergedState: cloudState, nextMeta: cloneSyncMeta(localSyncMeta) };

    let syncOutcome: CloudSyncOutcome = {
      syncedCount: 0,
      failedPaths: [],
      quotaExceeded: false,
      errorMessage: null,
    };

    const hasDirty =
      USER_FIELD_KEYS.some((k) => nextMeta.user[k].dirty) ||
      COLLECTION_KEYS.some((k) => nextMeta.collections[k].dirty) ||
      Object.values(nextMeta.days).some((d) => DAY_FIELD_KEYS.some((f) => d[f].dirty));

    if (
      localState.onboardingCompleted &&
      (hasDirty || JSON.stringify(mergedState) !== JSON.stringify(cloudState))
    ) {
      syncOutcome = await syncStateDiffToCloudInternal(
        user,
        mergedState,
        cloudState,
        knownDocs,
        nextMeta,
        {
          onCommitUserField: (field, ver, digest, prevMs) => {
            nextMeta.user[field] = markFieldMetaConfirmedByWrite(
              nextMeta.user[field],
              ver,
              digest,
              prevMs,
            );
          },
          onCommitDayField: (dateId, field, ver, digest, prevMs) => {
            const dm = getOrCreateDayMeta(nextMeta, dateId);
            dm[field] = markFieldMetaConfirmedByWrite(dm[field], ver, digest, prevMs);
          },
          onCommitCollection: (key, ver, digest, prevMs) => {
            nextMeta.collections[key] = markFieldMetaConfirmedByWrite(
              nextMeta.collections[key],
              ver,
              digest,
              prevMs,
            );
          },
        },
      );
    }

    return {
      mergedState,
      nextSyncMeta: nextMeta,
      knownDocs,
      hadCloudAccount: true,
      syncOutcome,
    };
  });
}

async function syncStateDiffToCloudInternal(
  user: User,
  nextState: AppState,
  prevState: AppState | null,
  knownDocs: CloudKnownDocs,
  syncMeta: SyncMetaState | null,
  commitCallbacks?: SyncMetaCommitCallbacks,
): Promise<CloudSyncOutcome> {
  const outcome: CloudSyncOutcome = {
    syncedCount: 0,
    failedPaths: [],
    quotaExceeded: false,
    errorMessage: null,
  };

  if (!user.emailVerified) return outcome;
  const uid = user.uid;

  const describeSyncArea = (path: string): string => {
    if (path.includes('/days/')) return `registro do dia ${path.split('/days/')[1] || ''}`;
    if (path.includes('/weightLogs/')) return 'pesagens';
    if (path.includes('/bodyMeasurements/')) return 'medidas corporais';
    if (path.includes('/customFoods/')) return 'alimentos personalizados';
    if (path.includes('/favoriteMeals/')) return 'refeições favoritas';
    if (path.includes('/shoppingItems/')) return 'lista de compras';
    if (path.includes('/weeklyPlanItems/')) return 'plano semanal';
    return 'perfil/suplementos';
  };

  const recordStep = async (
    path: string,
    fn: () => Promise<void>,
    changedFields?: string[],
  ): Promise<boolean> => {
    if (outcome.quotaExceeded) return false;
    try {
      await fn();
      outcome.syncedCount += 1;
      return true;
    } catch (error) {
      const code = getFirebaseErrorCode(error) || 'unknown';
      const rawMessage = error instanceof Error ? error.message : String(error ?? '');
      console.warn(`[NutriFlow Sync] Erro isolado em ${path}:`, {
        code,
        changedFields,
        message: rawMessage,
        error,
      });
      outcome.failedPaths.push(path);
      if (isQuotaExceededError(error)) {
        outcome.quotaExceeded = true;
      }
      if (!outcome.errorMessage) {
        const base = formatFriendlyCloudError(error);
        const area = describeSyncArea(path);
        outcome.errorMessage = code.includes('permission-denied')
          ? `${base} (Área: ${area})`
          : base;
      }
      return false;
    }
  };

  // 1. User document (perfil, metas, lembretes, presets, suplementos) — atualização direcionada por campo
  const changedUserFields: UserFieldKey[] = [];
  for (const field of USER_FIELD_KEYS) {
    const isDirty = Boolean(syncMeta?.user[field].dirty);
    const diffed =
      !prevState ||
      computeSyncDigest(prevState[field]) !== computeSyncDigest(nextState[field]);
    if (!knownDocs.userExists || isDirty || diffed) {
      changedUserFields.push(field);
    }
  }

  if (changedUserFields.length > 0) {
    const capturedUserFields = changedUserFields.map((field) => ({
      field,
      version: syncMeta?.user[field].version ?? 0,
      digest: computeSyncDigest(nextState[field]),
      prevServerMs: syncMeta?.user[field].serverUpdatedAtMs ?? 0,
    }));

    const ok = await recordStep(
      `users/${uid}`,
      () => upsertUserDocSafe(user, nextState, knownDocs, changedUserFields),
      changedUserFields,
    );
    if (ok && commitCallbacks?.onCommitUserField) {
      for (const item of capturedUserFields) {
        commitCallbacks.onCommitUserField(
          item.field,
          item.version,
          item.digest,
          item.prevServerMs,
        );
      }
    }
  }

  // 2. Days (refeições, água, suplementos tomados, treinos) — atualização direcionada por campo
  for (const existingDateId of Array.from(knownDocs.days)) {
    if (outcome.quotaExceeded) break;
    if (!nextState.days[existingDateId]) {
      const delDayPath = `users/${uid}/days/${existingDateId}`;
      await recordStep(delDayPath, async () => {
        await deleteDoc(doc(db, 'users', uid, 'days', existingDateId));
        knownDocs.days.delete(existingDateId);
      });
    }
  }

  for (const [dateId, nextDay] of Object.entries(nextState.days)) {
    if (outcome.quotaExceeded) break;
    if (!ISO_DATE_RE.test(dateId)) continue;
    const prevDay = prevState?.days[dateId];
    const isKnown = knownDocs.days.has(dateId);
    const dayMeta = syncMeta?.days[dateId];

    const meaningful =
      (Number(nextDay.water) || 0) > 0 ||
      (nextDay.foods?.length || 0) > 0 ||
      (nextDay.takenSupplements?.length || 0) > 0 ||
      (nextDay.workouts?.length || 0) > 0;
    const hasDirtyDayField = Boolean(
      dayMeta && DAY_FIELD_KEYS.some((f) => dayMeta[f].dirty),
    );

    if (!isKnown && !meaningful && !hasDirtyDayField) continue;

    const changedDayFields: DayFieldKey[] = [];
    for (const field of DAY_FIELD_KEYS) {
      const isFieldDirty = Boolean(dayMeta?.[field].dirty);
      const prevDigest = computeSyncDigest(normalizeDayFieldValue(prevDay, field));
      const nextDigest = computeSyncDigest(normalizeDayFieldValue(nextDay, field));
      if (!isKnown || isFieldDirty || prevDigest !== nextDigest) {
        changedDayFields.push(field);
      }
    }

    if (changedDayFields.length === 0) continue;

    const capturedDayFields = changedDayFields.map((field) => ({
      field,
      version: dayMeta?.[field].version ?? 0,
      digest: computeSyncDigest(normalizeDayFieldValue(nextDay, field)),
      prevServerMs: dayMeta?.[field].serverUpdatedAtMs ?? 0,
    }));

    const dayPath = `users/${uid}/days/${dateId}`;
    const dayRef = doc(db, 'users', uid, 'days', dateId);
    const ok = await recordStep(
      dayPath,
      () => upsertDayFieldsSafe(dayRef, uid, dateId, nextDay, changedDayFields, knownDocs.days),
      changedDayFields,
    );
    if (ok && commitCallbacks?.onCommitDayField) {
      for (const item of capturedDayFields) {
        commitCallbacks.onCommitDayField(
          dateId,
          item.field,
          item.version,
          item.digest,
          item.prevServerMs,
        );
      }
    }
  }

  // 3. Weight logs
  if (
    !outcome.quotaExceeded &&
    (!prevState || JSON.stringify(prevState.weightLogs) !== JSON.stringify(nextState.weightLogs))
  ) {
    const entries = buildWeightDocEntries(nextState.weightLogs);
    const prevEntriesMap = new Map(
      (prevState ? buildWeightDocEntries(prevState.weightLogs) : []).map((e) => [e.docId, e]),
    );
    const desiredIds = new Set(entries.map((e) => e.docId));

    for (const existingId of Array.from(knownDocs.weightLogs)) {
      if (outcome.quotaExceeded) break;
      if (!desiredIds.has(existingId)) {
        const delPath = `users/${uid}/weightLogs/${existingId}`;
        await recordStep(delPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'weightLogs', existingId));
          knownDocs.weightLogs.delete(existingId);
        });
      }
    }

    for (const entry of entries) {
      if (outcome.quotaExceeded) break;
      const isKnown = knownDocs.weightLogs.has(entry.docId);
      const prevEntry = prevEntriesMap.get(entry.docId);
      if (
        isKnown &&
        prevEntry &&
        prevEntry.sortOrder === entry.sortOrder &&
        JSON.stringify(prevEntry.log) === JSON.stringify(entry.log)
      ) {
        continue;
      }

      const docPath = `users/${uid}/weightLogs/${entry.docId}`;
      const ref = doc(db, 'users', uid, 'weightLogs', entry.docId);
      const mutable = {
        ownerId: uid,
        date: entry.log.date,
        weight: entry.log.weight,
        note: entry.log.note,
        sortOrder: entry.sortOrder,
        updatedAt: serverTimestamp(),
      };
      await recordStep(docPath, () =>
        upsertFirestoreDocSafe(ref, mutable, knownDocs.weightLogs, entry.docId),
      );
    }
  }

  // 4. Custom foods
  if (
    !outcome.quotaExceeded &&
    (!prevState || JSON.stringify(prevState.customFoods) !== JSON.stringify(nextState.customFoods))
  ) {
    const foodMap = new Map<string, FoodCatalogItem>();
    nextState.customFoods.forEach((f) => {
      const fid = sanitizeFirestoreId(f.id, 'food');
      foodMap.set(fid, { ...f, id: fid });
    });

    for (const existingId of Array.from(knownDocs.customFoods)) {
      if (outcome.quotaExceeded) break;
      if (!foodMap.has(existingId)) {
        const delPath = `users/${uid}/customFoods/${existingId}`;
        await recordStep(delPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'customFoods', existingId));
          knownDocs.customFoods.delete(existingId);
        });
      }
    }

    for (const [foodId, food] of foodMap.entries()) {
      if (outcome.quotaExceeded) break;
      const prevFood = prevState?.customFoods.find(
        (p) => sanitizeFirestoreId(p.id, 'food') === foodId,
      );
      const isKnown = knownDocs.customFoods.has(foodId);
      if (isKnown && prevFood && JSON.stringify(prevFood) === JSON.stringify(food)) continue;

      const docPath = `users/${uid}/customFoods/${foodId}`;
      const ref = doc(db, 'users', uid, 'customFoods', foodId);
      const mutable = buildCustomFoodPayload(uid, foodId, food);
      await recordStep(docPath, () =>
        upsertFirestoreDocSafe(ref, mutable, knownDocs.customFoods, foodId),
      );
    }
  }

  // 5. Favorite meals
  if (
    !outcome.quotaExceeded &&
    (!prevState || JSON.stringify(prevState.favoriteMeals) !== JSON.stringify(nextState.favoriteMeals))
  ) {
    const mealMap = new Map<string, FavoriteMeal>();
    nextState.favoriteMeals.forEach((m) => {
      const mid = sanitizeFirestoreId(m.id, 'fav');
      if (Array.isArray(m.items) && m.items.length > 0) {
        mealMap.set(mid, { ...m, id: mid });
      }
    });

    for (const existingId of Array.from(knownDocs.favoriteMeals)) {
      if (outcome.quotaExceeded) break;
      if (!mealMap.has(existingId)) {
        const delPath = `users/${uid}/favoriteMeals/${existingId}`;
        await recordStep(delPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'favoriteMeals', existingId));
          knownDocs.favoriteMeals.delete(existingId);
        });
      }
    }

    for (const [mealId, fav] of mealMap.entries()) {
      if (outcome.quotaExceeded) break;
      const prevMeal = prevState?.favoriteMeals.find(
        (p) => sanitizeFirestoreId(p.id, 'fav') === mealId,
      );
      const isKnown = knownDocs.favoriteMeals.has(mealId);
      if (isKnown && prevMeal && JSON.stringify(prevMeal) === JSON.stringify(fav)) continue;

      const mutable = buildFavoriteMealPayload(uid, mealId, fav);
      if (!mutable) continue;
      const docPath = `users/${uid}/favoriteMeals/${mealId}`;
      const ref = doc(db, 'users', uid, 'favoriteMeals', mealId);
      await recordStep(docPath, () =>
        upsertFirestoreDocSafe(ref, mutable, knownDocs.favoriteMeals, mealId),
      );
    }
  }

  // 6. Body measurements
  if (
    !outcome.quotaExceeded &&
    (!prevState ||
      JSON.stringify(prevState.bodyMeasurements) !== JSON.stringify(nextState.bodyMeasurements))
  ) {
    const measMap = new Map<string, BodyMeasurementLog>();
    nextState.bodyMeasurements.forEach((m) => {
      const mid = sanitizeFirestoreId(m.id, 'meas');
      measMap.set(mid, { ...m, id: mid });
    });

    for (const existingId of Array.from(knownDocs.bodyMeasurements)) {
      if (outcome.quotaExceeded) break;
      if (!measMap.has(existingId)) {
        const delPath = `users/${uid}/bodyMeasurements/${existingId}`;
        await recordStep(delPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'bodyMeasurements', existingId));
          knownDocs.bodyMeasurements.delete(existingId);
        });
      }
    }

    for (const [entryId, meas] of measMap.entries()) {
      if (outcome.quotaExceeded) break;
      const prevMeas = prevState?.bodyMeasurements.find(
        (p) => sanitizeFirestoreId(p.id, 'meas') === entryId,
      );
      const isKnown = knownDocs.bodyMeasurements.has(entryId);
      if (isKnown && prevMeas && JSON.stringify(prevMeas) === JSON.stringify(meas)) continue;

      const mutable = buildBodyMeasurementPayload(uid, entryId, meas);
      if (!mutable) continue;
      const docPath = `users/${uid}/bodyMeasurements/${entryId}`;
      const ref = doc(db, 'users', uid, 'bodyMeasurements', entryId);
      await recordStep(docPath, () =>
        upsertFirestoreDocSafe(ref, mutable, knownDocs.bodyMeasurements, entryId),
      );
    }
  }

  // 7. Legacy shopping list items (apenas sincroniza se houver alteração real)
  if (
    !outcome.quotaExceeded &&
    (!prevState || JSON.stringify(prevState.shoppingList) !== JSON.stringify(nextState.shoppingList))
  ) {
    const shopMap = new Map<string, ShoppingListItem>();
    nextState.shoppingList.slice(0, 120).forEach((item) => {
      const sid = sanitizeFirestoreId(item.id, 'shop');
      shopMap.set(sid, { ...item, id: sid });
    });

    for (const existingId of Array.from(knownDocs.shoppingItems)) {
      if (outcome.quotaExceeded) break;
      if (!shopMap.has(existingId)) {
        const delPath = `users/${uid}/shoppingItems/${existingId}`;
        await recordStep(delPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'shoppingItems', existingId));
          knownDocs.shoppingItems.delete(existingId);
        });
      }
    }

    for (const [itemId, item] of shopMap.entries()) {
      if (outcome.quotaExceeded) break;
      const prevItem = prevState?.shoppingList.find(
        (p) => sanitizeFirestoreId(p.id, 'shop') === itemId,
      );
      const isKnown = knownDocs.shoppingItems.has(itemId);
      if (isKnown && prevItem && JSON.stringify(prevItem) === JSON.stringify(item)) continue;

      const mutable = buildShoppingItemPayload(uid, itemId, item);
      if (!mutable) continue;
      const docPath = `users/${uid}/shoppingItems/${itemId}`;
      const ref = doc(db, 'users', uid, 'shoppingItems', itemId);
      await recordStep(docPath, () =>
        upsertFirestoreDocSafe(ref, mutable, knownDocs.shoppingItems, itemId),
      );
    }
  }

  // 8. Legacy weekly plan items (apenas sincroniza se houver alteração real)
  if (
    !outcome.quotaExceeded &&
    (!prevState || JSON.stringify(prevState.weeklyPlan) !== JSON.stringify(nextState.weeklyPlan))
  ) {
    const wpMap = new Map<string, WeeklyPlanItem>();
    (nextState.weeklyPlan || []).slice(0, 200).forEach((item) => {
      const wid = sanitizeFirestoreId(item.id, 'wp');
      wpMap.set(wid, { ...item, id: wid });
    });

    for (const existingId of Array.from(knownDocs.weeklyPlanItems)) {
      if (outcome.quotaExceeded) break;
      if (!wpMap.has(existingId)) {
        const delPath = `users/${uid}/weeklyPlanItems/${existingId}`;
        await recordStep(delPath, async () => {
          await deleteDoc(doc(db, 'users', uid, 'weeklyPlanItems', existingId));
          knownDocs.weeklyPlanItems.delete(existingId);
        });
      }
    }

    for (const [itemId, wpItem] of wpMap.entries()) {
      if (outcome.quotaExceeded) break;
      const prevWp = prevState?.weeklyPlan.find(
        (p) => sanitizeFirestoreId(p.id, 'wp') === itemId,
      );
      const isKnown = knownDocs.weeklyPlanItems.has(itemId);
      if (isKnown && prevWp && JSON.stringify(prevWp) === JSON.stringify(wpItem)) continue;

      const mutable = buildWeeklyPlanItemPayload(uid, itemId, wpItem);
      if (!mutable) continue;
      const docPath = `users/${uid}/weeklyPlanItems/${itemId}`;
      const ref = doc(db, 'users', uid, 'weeklyPlanItems', itemId);
      await recordStep(docPath, () =>
        upsertFirestoreDocSafe(ref, mutable, knownDocs.weeklyPlanItems, itemId),
      );
    }
  }

  // Confirmação por coleção quando nenhum item da coleção falhou
  const maybeCommitCollection = (key: CollectionKey, prefix: string) => {
    const failedInCol = outcome.failedPaths.some((p) => p.includes(`/${prefix}/`));
    if (!failedInCol && !outcome.quotaExceeded && commitCallbacks?.onCommitCollection) {
      const cMeta = syncMeta?.collections[key];
      const changed =
        Boolean(cMeta?.dirty) ||
        !prevState ||
        computeSyncDigest(prevState[key]) !== computeSyncDigest(nextState[key]);
      if (changed) {
        commitCallbacks.onCommitCollection(
          key,
          cMeta?.version ?? 0,
          computeSyncDigest(nextState[key]),
          cMeta?.serverUpdatedAtMs ?? 0,
        );
      }
    }
  };
  maybeCommitCollection('weightLogs', 'weightLogs');
  maybeCommitCollection('customFoods', 'customFoods');
  maybeCommitCollection('favoriteMeals', 'favoriteMeals');
  maybeCommitCollection('bodyMeasurements', 'bodyMeasurements');
  maybeCommitCollection('shoppingList', 'shoppingItems');
  maybeCommitCollection('weeklyPlan', 'weeklyPlanItems');

  return outcome;
}

export async function syncStateDiffToCloud(
  user: User,
  nextState: AppState,
  prevState: AppState | null,
  knownDocs: CloudKnownDocs,
  syncMeta: SyncMetaState | null = null,
  commitCallbacks?: SyncMetaCommitCallbacks,
): Promise<CloudSyncOutcome> {
  return enqueueUidWrite(user.uid, () =>
    syncStateDiffToCloudInternal(user, nextState, prevState, knownDocs, syncMeta, commitCallbacks),
  );
}

export interface RemotePatchCallbacks {
  knownDocs: CloudKnownDocs;
  onCloudUserDoc: (
    patch: Partial<Pick<AppState, UserFieldKey>>,
    cloudUpdatedAtMs: number,
    fromCache: boolean,
  ) => void;
  onCloudDays: (
    days: Record<string, { data: DayData; updatedAtMs: number }>,
    fromCache: boolean,
  ) => void;
  onCloudCollection: <K extends CollectionKey>(
    key: K,
    value: AppState[K],
    cloudUpdatedAtMs: number,
    fromCache: boolean,
  ) => void;
  onSyncError: (message: string) => void;
}

export function subscribeToCloudState(
  user: User,
  callbacks: RemotePatchCallbacks,
): () => void {
  const uid = user.uid;
  const unsubscribers: Unsubscribe[] = [];

  const handleSnapshotError = (err: unknown, path: string) => {
    console.warn(`[NutriFlow Sync] Listener em ${path} falhou:`, err);
    callbacks.onSyncError(formatFriendlyCloudError(err));
  };

  unsubscribers.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache || !snap.exists()) return;
        callbacks.knownDocs.userExists = true;
        const data = snap.data() as Partial<AppState> & { updatedAt?: unknown };
        const patch: Partial<Pick<AppState, UserFieldKey>> = {};
        if (data.onboardingCompleted !== undefined) {
          patch.onboardingCompleted = Boolean(data.onboardingCompleted);
        }
        if (data.profile) patch.profile = data.profile;
        if (data.reminder) patch.reminder = data.reminder;
        if (data.fasting) patch.fasting = data.fasting;
        if (typeof data.selectedDate === 'string' && ISO_DATE_RE.test(data.selectedDate)) {
          patch.selectedDate = data.selectedDate;
        }
        if (Array.isArray(data.waterPresets)) patch.waterPresets = data.waterPresets;
        if (Array.isArray(data.supplements)) patch.supplements = data.supplements;
        callbacks.onCloudUserDoc(
          patch,
          readFirestoreTimestampMs(data.updatedAt),
          snap.metadata.fromCache,
        );
      },
      (err) => handleSnapshotError(err, `users/${uid}`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'days'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const nextDays: Record<string, { data: DayData; updatedAtMs: number }> = {};
        callbacks.knownDocs.days.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.days.add(docSnap.id);
          const d = docSnap.data() as Partial<DayData> & { updatedAt?: unknown };
          nextDays[docSnap.id] = {
            data: {
              water: Math.max(0, Number(d.water) || 0),
              foods: Array.isArray(d.foods) ? d.foods : [],
              takenSupplements: Array.isArray(d.takenSupplements) ? d.takenSupplements : [],
              workouts: Array.isArray(d.workouts) ? d.workouts : [],
            },
            updatedAtMs: readFirestoreTimestampMs(d.updatedAt),
          };
        });
        callbacks.onCloudDays(nextDays, snap.metadata.fromCache);
      },
      (err) => handleSnapshotError(err, `users/${uid}/days`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'weightLogs'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const list: Array<WeightLog & { sortOrder: number }> = [];
        let maxUpdatedAtMs = 0;
        callbacks.knownDocs.weightLogs.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.weightLogs.add(docSnap.id);
          const w = docSnap.data() as Partial<WeightLog & { sortOrder?: number; updatedAt?: unknown }>;
          maxUpdatedAtMs = Math.max(maxUpdatedAtMs, readFirestoreTimestampMs(w.updatedAt));
          if (typeof w.date === 'string' && typeof w.weight === 'number') {
            list.push({
              date: w.date,
              weight: w.weight,
              note: typeof w.note === 'string' ? w.note : '',
              sortOrder: typeof w.sortOrder === 'number' ? w.sortOrder : 0,
            });
          }
        });
        list.sort((a, b) => a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder);
        callbacks.onCloudCollection(
          'weightLogs',
          list.map(({ date, weight, note }) => ({ date, weight, note })),
          maxUpdatedAtMs,
          snap.metadata.fromCache,
        );
      },
      (err) => handleSnapshotError(err, `users/${uid}/weightLogs`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'customFoods'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const foods: FoodCatalogItem[] = [];
        let maxUpdatedAtMs = 0;
        callbacks.knownDocs.customFoods.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.customFoods.add(docSnap.id);
          const f = docSnap.data() as FoodCatalogItem & { updatedAt?: unknown };
          maxUpdatedAtMs = Math.max(maxUpdatedAtMs, readFirestoreTimestampMs(f.updatedAt));
          if (f && f.name) foods.push(f);
        });
        callbacks.onCloudCollection('customFoods', foods, maxUpdatedAtMs, snap.metadata.fromCache);
      },
      (err) => handleSnapshotError(err, `users/${uid}/customFoods`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'favoriteMeals'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const meals: FavoriteMeal[] = [];
        let maxUpdatedAtMs = 0;
        callbacks.knownDocs.favoriteMeals.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.favoriteMeals.add(docSnap.id);
          const m = docSnap.data() as FavoriteMeal & { updatedAt?: unknown };
          maxUpdatedAtMs = Math.max(maxUpdatedAtMs, readFirestoreTimestampMs(m.updatedAt));
          if (m && m.name && Array.isArray(m.items)) meals.push(m);
        });
        callbacks.onCloudCollection('favoriteMeals', meals, maxUpdatedAtMs, snap.metadata.fromCache);
      },
      (err) => handleSnapshotError(err, `users/${uid}/favoriteMeals`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'bodyMeasurements'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const meas: BodyMeasurementLog[] = [];
        let maxUpdatedAtMs = 0;
        callbacks.knownDocs.bodyMeasurements.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.bodyMeasurements.add(docSnap.id);
          const m = docSnap.data() as BodyMeasurementLog & { updatedAt?: unknown };
          maxUpdatedAtMs = Math.max(maxUpdatedAtMs, readFirestoreTimestampMs(m.updatedAt));
          if (m && typeof m.date === 'string') meas.push({ ...m, id: docSnap.id });
        });
        callbacks.onCloudCollection('bodyMeasurements', meas, maxUpdatedAtMs, snap.metadata.fromCache);
      },
      (err) => handleSnapshotError(err, `users/${uid}/bodyMeasurements`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'shoppingItems'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const items: ShoppingListItem[] = [];
        let maxUpdatedAtMs = 0;
        callbacks.knownDocs.shoppingItems.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.shoppingItems.add(docSnap.id);
          const s = docSnap.data() as ShoppingListItem & { updatedAt?: unknown };
          maxUpdatedAtMs = Math.max(maxUpdatedAtMs, readFirestoreTimestampMs(s.updatedAt));
          if (s && s.name) items.push({ ...s, id: docSnap.id });
        });
        callbacks.onCloudCollection('shoppingList', items, maxUpdatedAtMs, snap.metadata.fromCache);
      },
      (err) => handleSnapshotError(err, `users/${uid}/shoppingItems`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'weeklyPlanItems'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        const items: WeeklyPlanItem[] = [];
        let maxUpdatedAtMs = 0;
        callbacks.knownDocs.weeklyPlanItems.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.weeklyPlanItems.add(docSnap.id);
          const w = docSnap.data() as WeeklyPlanItem & { updatedAt?: unknown };
          maxUpdatedAtMs = Math.max(maxUpdatedAtMs, readFirestoreTimestampMs(w.updatedAt));
          if (w && w.name) items.push({ ...w, id: docSnap.id });
        });
        callbacks.onCloudCollection('weeklyPlan', items, maxUpdatedAtMs, snap.metadata.fromCache);
      },
      (err) => handleSnapshotError(err, `users/${uid}/weeklyPlanItems`),
    ),
  );

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

const VALID_PHOTO_POSES = new Set<ProgressPhotoPose>(['frente', 'lado', 'costas']);

function normalizeCloudPhotoDoc(
  docId: string,
  raw: Record<string, unknown>,
): ProgressPhotoEntry | null {
  const dataUrl = typeof raw.dataUrl === 'string' ? raw.dataUrl : '';
  if (!dataUrl || dataUrl.length < 30) return null;
  const pose = VALID_PHOTO_POSES.has(raw.pose as ProgressPhotoPose)
    ? (raw.pose as ProgressPhotoPose)
    : 'frente';
  const entry: ProgressPhotoEntry = {
    id: docId,
    date: sanitizeIsoDate(raw.date),
    pose,
    note: typeof raw.note === 'string' ? raw.note : '',
    dataUrl,
    createdAt: Number(raw.photoCreatedAt) || Date.now(),
  };
  const weightKg = Number(raw.weightKg);
  if (Number.isFinite(weightKg) && weightKg >= 20 && weightKg <= 400) {
    entry.weightKg = Math.round(weightKg * 10) / 10;
  }
  return entry;
}

export async function uploadProgressPhotoToCloud(
  user: User,
  entry: ProgressPhotoEntry,
): Promise<void> {
  if (!user.emailVerified) return;
  if (!entry.dataUrl || entry.dataUrl.length > 455000) {
    throw new Error('Imagem excede o limite de tamanho para sincronização.');
  }
  const uid = user.uid;
  const photoId = sanitizeFirestoreId(entry.id, 'photo');
  const photoRef = doc(db, 'users', uid, 'progressPhotos', photoId);
  const basePayload = {
    ownerId: uid,
    id: photoId,
    date: sanitizeIsoDate(entry.date),
    pose: VALID_PHOTO_POSES.has(entry.pose) ? entry.pose : 'frente',
    note: String(entry.note || '').trim().slice(0, 160),
    photoCreatedAt: Math.round(clampNum(entry.createdAt, Date.now(), 0, 4102444800000)),
    dataUrl: entry.dataUrl,
    ...(Number.isFinite(Number(entry.weightKg)) &&
    Number(entry.weightKg) >= 20 &&
    Number(entry.weightKg) <= 400
      ? { weightKg: Math.round(Number(entry.weightKg) * 10) / 10 }
      : {}),
  };

  try {
    const existingSnap = await getDoc(photoRef);
    if (existingSnap.exists()) {
      await updateDoc(
        photoRef,
        stripUndefinedDeep({
          ...basePayload,
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await setDoc(
        photoRef,
        stripUndefinedDeep({
          ...basePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }
  } catch (error) {
    console.warn(`[NutriFlow Sync] Erro ao enviar foto ${photoId}:`, error);
    throw new Error(formatFriendlyCloudError(error));
  }
}

export async function deleteProgressPhotoFromCloud(user: User, photoId: string): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const cleanId = sanitizeFirestoreId(photoId, 'photo');
  const photoRef = doc(db, 'users', uid, 'progressPhotos', cleanId);
  try {
    await deleteDoc(photoRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/progressPhotos/${cleanId}`);
  }
}

export async function syncProgressPhotosWithCloud(user: User): Promise<ProgressPhotoEntry[]> {
  if (!user.emailVerified) return listProgressPhotos();
  const uid = user.uid;
  const photosPath = `users/${uid}/progressPhotos`;

  let cloudSnap;
  try {
    cloudSnap = await getDocs(
      query(collection(db, 'users', uid, 'progressPhotos'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, photosPath);
  }

  const cloudById = new Map<string, ProgressPhotoEntry>();
  cloudSnap.forEach((docSnap) => {
    const normalized = normalizeCloudPhotoDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
    if (normalized) cloudById.set(normalized.id, normalized);
  });

  const localPhotos = await listProgressPhotos();
  const missingOnCloud: ProgressPhotoEntry[] = [];
  for (const localPhoto of localPhotos) {
    const cleanId = sanitizeFirestoreId(localPhoto.id, 'photo');
    if (!cloudById.has(cleanId) && !cloudById.has(localPhoto.id)) {
      missingOnCloud.push({ ...localPhoto, id: cleanId });
    }
  }

  if (missingOnCloud.length > 0) {
    for (const item of missingOnCloud) {
      if (item.dataUrl.length <= 455000) {
        try {
          await uploadProgressPhotoToCloud(user, item);
          cloudById.set(item.id, item);
        } catch (err) {
          if (isQuotaExceededError(err)) break;
        }
      }
    }
  }

  const cloudEntries = Array.from(cloudById.values());
  await upsertProgressPhotoList(cloudEntries);
  return listProgressPhotos();
}

export function subscribeToCloudProgressPhotos(
  user: User,
  onPhotosUpdated: (photos: ProgressPhotoEntry[]) => void,
): Unsubscribe {
  if (!user.emailVerified) return () => {};
  const uid = user.uid;
  return onSnapshot(
    query(collection(db, 'users', uid, 'progressPhotos'), where('ownerId', '==', uid)),
    async (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      const entries: ProgressPhotoEntry[] = [];
      snap.forEach((docSnap) => {
        const normalized = normalizeCloudPhotoDoc(docSnap.id, docSnap.data() as Record<string, unknown>);
        if (normalized) entries.push(normalized);
      });
      await upsertProgressPhotoList(entries);
      const merged = await listProgressPhotos();
      onPhotosUpdated(merged);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/progressPhotos`);
      } catch {
        // Ignore non-fatal snapshot listener warnings
      }
    },
  );
}
