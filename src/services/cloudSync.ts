import { SocialLogin } from '@capgo/capacitor-social-login';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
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
  writeBatch,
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

function buildDayMutablePayload(uid: string, dateId: string, day: DayData): Record<string, unknown> {
  const foods = (Array.isArray(day.foods) ? day.foods : [])
    .slice(0, 120)
    .map((item, idx) => sanitizeLoggedFood(item, idx))
    .filter((item): item is LoggedFoodItem => Boolean(item));
  const takenSupplements = (Array.isArray(day.takenSupplements) ? day.takenSupplements : [])
    .slice(0, 30)
    .map((id, idx) => sanitizeFirestoreId(id, `sup_${idx}`));
  const workouts = (Array.isArray(day.workouts) ? day.workouts : [])
    .slice(0, 20)
    .map((w, idx) => sanitizeWorkout(w, idx))
    .filter((w): w is WorkoutLog => Boolean(w));

  return {
    ownerId: uid,
    date: dateId,
    water: Math.round(clampNum(day.water, 0, 0, 50000)),
    foods,
    takenSupplements,
    workouts,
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
    photoURL: String(user.photoURL || '').slice(0, 512),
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
          'ID de cliente Web do Google não configurado. Use E-mail e senha enquanto ajusta a configuração.',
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
            'Login com Google no APK aguarda o cadastro do app Android (com.nutriflow.app) e da chave SHA-1 no Firebase Console, ou não há conta Google disponível neste aparelho. Você também pode entrar com E-mail e senha.',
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
            'Já existe uma conta com este e-mail usando outro método de acesso. Tente entrar com E-mail e senha.',
        };
      }

      return {
        errorMessage:
          'Não foi possível concluir o login com Google no APK neste momento. Você também pode usar E-mail e senha.',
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
          'O login por pop-up do Google não é suportado neste ambiente. Você pode entrar usando E-mail e senha.',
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

export interface EmailAuthResult {
  user?: User;
  needsEmailVerification?: boolean;
  email?: string;
  errorMessage?: string;
}

function mapEmailAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/email-already-in-use') {
    return 'Este e-mail já está cadastrado. Use a aba Entrar ou clique em "Esqueci minha senha".';
  }
  if (code === 'auth/invalid-email') {
    return 'Digite um endereço de e-mail válido.';
  }
  if (code === 'auth/weak-password') {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'E-mail ou senha incorretos. Confira os dados e tente novamente.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'O login por E-mail/senha precisa estar ativado no Firebase Console (Authentication > Método de login).';
  }
  if (code === 'auth/network-request-failed') {
    return 'Sem conexão com a internet para concluir a autenticação.';
  }
  if (code === 'auth/user-disabled') {
    return 'Esta conta foi desativada no Firebase.';
  }
  return 'Não foi possível concluir a autenticação com e-mail e senha agora.';
}

export async function signUpWithEmailPassword(
  rawEmail: string,
  password: string,
  rawDisplayName?: string,
): Promise<EmailAuthResult> {
  const email = rawEmail.trim();
  const displayName = (rawDisplayName || '').trim().slice(0, 80);
  if (!email) {
    return { errorMessage: 'Informe seu e-mail.' };
  }
  if (password.length < 6) {
    return { errorMessage: 'A senha deve ter pelo menos 6 caracteres.' };
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName) {
      await updateProfile(credential.user, { displayName }).catch(() => {});
    }
    await sendEmailVerification(credential.user).catch(() => {});
    return {
      user: credential.user,
      needsEmailVerification: !credential.user.emailVerified,
      email: credential.user.email || email,
    };
  } catch (error: unknown) {
    return { errorMessage: mapEmailAuthError(error) };
  }
}

export async function signInWithEmailPassword(
  rawEmail: string,
  password: string,
): Promise<EmailAuthResult> {
  const email = rawEmail.trim();
  if (!email || !password) {
    return { errorMessage: 'Preencha e-mail e senha para entrar.' };
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    if (!credential.user.emailVerified) {
      return {
        user: credential.user,
        needsEmailVerification: true,
        email: credential.user.email || email,
      };
    }
    return {
      user: credential.user,
      needsEmailVerification: false,
      email: credential.user.email || email,
    };
  } catch (error: unknown) {
    return { errorMessage: mapEmailAuthError(error) };
  }
}

export async function resendAccountVerificationEmail(): Promise<{
  sent: boolean;
  errorMessage?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { sent: false, errorMessage: 'Nenhuma sessão aguardando verificação.' };
  }
  try {
    await sendEmailVerification(user);
    return { sent: true };
  } catch (error: unknown) {
    return { sent: false, errorMessage: mapEmailAuthError(error) };
  }
}

export async function refreshAndCheckEmailVerified(): Promise<{
  verified: boolean;
  user?: User;
  errorMessage?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { verified: false, errorMessage: 'Faça login novamente para verificar.' };
  }
  try {
    await user.reload();
    const current = auth.currentUser;
    if (current && current.emailVerified) {
      await current.getIdToken(true);
      return { verified: true, user: current };
    }
    return {
      verified: false,
      errorMessage:
        'Seu e-mail ainda aparece como não verificado. Abra o link enviado para sua caixa de entrada ou spam.',
    };
  } catch (error: unknown) {
    return { verified: false, errorMessage: mapEmailAuthError(error) };
  }
}

export async function sendAccountPasswordReset(
  rawEmail: string,
): Promise<{ sent: boolean; errorMessage?: string }> {
  const email = rawEmail.trim();
  if (!email) {
    return { sent: false, errorMessage: 'Digite seu e-mail primeiro para receber o link de redefinição.' };
  }
  try {
    await sendPasswordResetEmail(auth, email);
    return { sent: true };
  } catch (error: unknown) {
    return { sent: false, errorMessage: mapEmailAuthError(error) };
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

export async function initializeCloudSessionForUser(
  user: User,
  localState: AppState,
): Promise<{
  mergedState: AppState;
  knownDocs: CloudKnownDocs;
  hadCloudAccount: boolean;
}> {
  if (!user.emailVerified) {
    throw new Error('Usuário sem e-mail verificado.');
  }

  const uid = user.uid;
  const knownDocs = createEmptyKnownDocs();
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!userSnap.exists()) {
    await uploadEntireStateToCloud(user, localState, knownDocs);
    return {
      mergedState: localState,
      knownDocs,
      hadCloudAccount: false,
    };
  }

  knownDocs.userExists = true;
  const userData = userSnap.data() as Partial<AppState>;

  const daysPath = `users/${uid}/days`;
  const weightPath = `users/${uid}/weightLogs`;
  const measPath = `users/${uid}/bodyMeasurements`;
  const foodsPath = `users/${uid}/customFoods`;
  const favPath = `users/${uid}/favoriteMeals`;
  const shopPath = `users/${uid}/shoppingItems`;
  const weeklyPath = `users/${uid}/weeklyPlanItems`;

  let daysSnap;
  let weightsSnap;
  let measSnap;
  let foodsSnap;
  let favsSnap;
  let shopSnap;
  let weeklySnap;

  try {
    daysSnap = await getDocs(
      query(collection(db, 'users', uid, 'days'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, daysPath);
  }

  try {
    weightsSnap = await getDocs(
      query(collection(db, 'users', uid, 'weightLogs'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, weightPath);
  }

  try {
    measSnap = await getDocs(
      query(collection(db, 'users', uid, 'bodyMeasurements'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, measPath);
  }

  try {
    foodsSnap = await getDocs(
      query(collection(db, 'users', uid, 'customFoods'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, foodsPath);
  }

  try {
    favsSnap = await getDocs(
      query(collection(db, 'users', uid, 'favoriteMeals'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, favPath);
  }

  try {
    shopSnap = await getDocs(
      query(collection(db, 'users', uid, 'shoppingItems'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, shopPath);
  }

  try {
    weeklySnap = await getDocs(
      query(collection(db, 'users', uid, 'weeklyPlanItems'), where('ownerId', '==', uid)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, weeklyPath);
  }

  const cloudDays: Record<string, DayData> = {};
  daysSnap.forEach((docSnap) => {
    knownDocs.days.add(docSnap.id);
    const d = docSnap.data() as Partial<DayData>;
    cloudDays[docSnap.id] = {
      water: Math.max(0, Number(d.water) || 0),
      foods: Array.isArray(d.foods) ? d.foods : [],
      takenSupplements: Array.isArray(d.takenSupplements) ? d.takenSupplements : [],
      workouts: Array.isArray(d.workouts) ? d.workouts : [],
    };
  });

  const weightDocs: Array<{ date: string; weight: number; note: string; sortOrder: number }> = [];
  weightsSnap.forEach((docSnap) => {
    knownDocs.weightLogs.add(docSnap.id);
    const w = docSnap.data() as Partial<WeightLog & { sortOrder?: number }>;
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
  measSnap.forEach((docSnap) => {
    knownDocs.bodyMeasurements.add(docSnap.id);
    const m = docSnap.data() as BodyMeasurementLog;
    if (m && typeof m.date === 'string') {
      cloudMeasurements.push({ ...m, id: docSnap.id });
    }
  });

  const cloudCustomFoods: FoodCatalogItem[] = [];
  foodsSnap.forEach((docSnap) => {
    knownDocs.customFoods.add(docSnap.id);
    const f = docSnap.data() as FoodCatalogItem;
    if (f && f.name) {
      cloudCustomFoods.push(f);
    }
  });

  const cloudFavoriteMeals: FavoriteMeal[] = [];
  favsSnap.forEach((docSnap) => {
    knownDocs.favoriteMeals.add(docSnap.id);
    const m = docSnap.data() as FavoriteMeal;
    if (m && m.name && Array.isArray(m.items)) {
      cloudFavoriteMeals.push(m);
    }
  });

  const cloudShoppingItems: ShoppingListItem[] = [];
  shopSnap.forEach((docSnap) => {
    knownDocs.shoppingItems.add(docSnap.id);
    const s = docSnap.data() as ShoppingListItem;
    if (s && s.name) {
      cloudShoppingItems.push({ ...s, id: docSnap.id });
    }
  });

  const cloudWeeklyPlan: WeeklyPlanItem[] = [];
  weeklySnap.forEach((docSnap) => {
    knownDocs.weeklyPlanItems.add(docSnap.id);
    const w = docSnap.data() as WeeklyPlanItem;
    if (w && w.name) {
      cloudWeeklyPlan.push({ ...w, id: docSnap.id });
    }
  });

  const cloudState = normalizeParsedAppState({
    onboardingCompleted: userData.onboardingCompleted,
    profile: userData.profile,
    reminder: userData.reminder,
    fasting: userData.fasting,
    selectedDate: userData.selectedDate,
    waterPresets: userData.waterPresets,
    supplements: userData.supplements,
    days: cloudDays,
    weightLogs: weightDocs.map(({ date, weight, note }) => ({ date, weight, note })),
    bodyMeasurements: cloudMeasurements,
    customFoods: cloudCustomFoods,
    favoriteMeals: cloudFavoriteMeals,
    weeklyPlan: cloudWeeklyPlan,
    shoppingList: cloudShoppingItems,
  });

  const mergedState = localState.onboardingCompleted
    ? mergeAppStates(cloudState, localState)
    : cloudState;

  if (localState.onboardingCompleted) {
    await syncStateDiffToCloud(user, mergedState, null, knownDocs);
  }

  return {
    mergedState,
    knownDocs,
    hadCloudAccount: true,
  };
}

async function uploadEntireStateToCloud(
  user: User,
  state: AppState,
  knownDocs: CloudKnownDocs,
): Promise<void> {
  const uid = user.uid;
  const ops: Array<{
    apply: (batch: ReturnType<typeof writeBatch>) => void;
    onSuccess: () => void;
    path: string;
  }> = [];

  ops.push({
    path: `users/${uid}`,
    apply: (batch) => {
      batch.set(doc(db, 'users', uid), buildUserDocPayload(user, state, true));
    },
    onSuccess: () => {
      knownDocs.userExists = true;
    },
  });

  for (const [dateId, day] of Object.entries(state.days)) {
    if (!ISO_DATE_RE.test(dateId)) continue;
    const meaningful =
      (Number(day.water) || 0) > 0 ||
      (day.foods?.length || 0) > 0 ||
      (day.takenSupplements?.length || 0) > 0 ||
      (day.workouts?.length || 0) > 0 ||
      dateId === state.selectedDate;
    if (!meaningful) continue;

    ops.push({
      path: `users/${uid}/days/${dateId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'days', dateId), {
          ...buildDayMutablePayload(uid, dateId, day),
          createdAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.days.add(dateId);
      },
    });
  }

  for (const item of buildWeightDocEntries(state.weightLogs)) {
    ops.push({
      path: `users/${uid}/weightLogs/${item.docId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'weightLogs', item.docId), {
          ownerId: uid,
          date: item.log.date,
          weight: item.log.weight,
          note: item.log.note,
          sortOrder: item.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.weightLogs.add(item.docId);
      },
    });
  }

  for (const food of state.customFoods) {
    const foodId = sanitizeFirestoreId(food.id, 'food');
    ops.push({
      path: `users/${uid}/customFoods/${foodId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'customFoods', foodId), {
          ...buildCustomFoodPayload(uid, foodId, food),
          createdAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.customFoods.add(foodId);
      },
    });
  }

  for (const fav of state.favoriteMeals) {
    const mealId = sanitizeFirestoreId(fav.id, 'fav');
    const payload = buildFavoriteMealPayload(uid, mealId, fav);
    if (!payload) continue;
    ops.push({
      path: `users/${uid}/favoriteMeals/${mealId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'favoriteMeals', mealId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.favoriteMeals.add(mealId);
      },
    });
  }

  for (const meas of state.bodyMeasurements) {
    const entryId = sanitizeFirestoreId(meas.id, 'meas');
    const payload = buildBodyMeasurementPayload(uid, entryId, meas);
    if (!payload) continue;
    ops.push({
      path: `users/${uid}/bodyMeasurements/${entryId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'bodyMeasurements', entryId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.bodyMeasurements.add(entryId);
      },
    });
  }

  for (const shop of state.shoppingList) {
    const itemId = sanitizeFirestoreId(shop.id, 'shop');
    const payload = buildShoppingItemPayload(uid, itemId, shop);
    if (!payload) continue;
    ops.push({
      path: `users/${uid}/shoppingItems/${itemId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'shoppingItems', itemId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.shoppingItems.add(itemId);
      },
    });
  }

  for (const wp of state.weeklyPlan || []) {
    const itemId = sanitizeFirestoreId(wp.id, 'wp');
    const payload = buildWeeklyPlanItemPayload(uid, itemId, wp);
    if (!payload) continue;
    ops.push({
      path: `users/${uid}/weeklyPlanItems/${itemId}`,
      apply: (batch) => {
        batch.set(doc(db, 'users', uid, 'weeklyPlanItems', itemId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      },
      onSuccess: () => {
        knownDocs.weeklyPlanItems.add(itemId);
      },
    });
  }

  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const slice = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((op) => op.apply(batch));
    try {
      await batch.commit();
      slice.forEach((op) => op.onSuccess());
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, slice[0]?.path || `users/${uid}`);
    }
  }
}

export async function syncStateDiffToCloud(
  user: User,
  nextState: AppState,
  prevState: AppState | null,
  knownDocs: CloudKnownDocs,
): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;

  // 1. User document
  const userNeedsWrite =
    !knownDocs.userExists ||
    !prevState ||
    prevState.onboardingCompleted !== nextState.onboardingCompleted ||
    prevState.selectedDate !== nextState.selectedDate ||
    JSON.stringify(prevState.profile) !== JSON.stringify(nextState.profile) ||
    JSON.stringify(prevState.reminder) !== JSON.stringify(nextState.reminder) ||
    JSON.stringify(prevState.fasting) !== JSON.stringify(nextState.fasting) ||
    JSON.stringify(prevState.waterPresets) !== JSON.stringify(nextState.waterPresets) ||
    JSON.stringify(prevState.supplements) !== JSON.stringify(nextState.supplements);

  if (userNeedsWrite) {
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);
    try {
      if (!knownDocs.userExists) {
        const batch = writeBatch(db);
        batch.set(userRef, buildUserDocPayload(user, nextState, true));
        await batch.commit();
        knownDocs.userExists = true;
      } else {
        await updateDoc(userRef, buildUserDocPayload(user, nextState, false));
      }
    } catch (error) {
      handleFirestoreError(
        error,
        knownDocs.userExists ? OperationType.UPDATE : OperationType.CREATE,
        userPath,
      );
    }
  }

  // 2. Days
  for (const existingDateId of Array.from(knownDocs.days)) {
    if (!nextState.days[existingDateId]) {
      const delDayPath = `users/${uid}/days/${existingDateId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'days', existingDateId));
        knownDocs.days.delete(existingDateId);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, delDayPath);
      }
    }
  }

  for (const [dateId, nextDay] of Object.entries(nextState.days)) {
    if (!ISO_DATE_RE.test(dateId)) continue;
    const prevDay = prevState?.days[dateId];
    const isKnown = knownDocs.days.has(dateId);
    const meaningful =
      (Number(nextDay.water) || 0) > 0 ||
      (nextDay.foods?.length || 0) > 0 ||
      (nextDay.takenSupplements?.length || 0) > 0 ||
      (nextDay.workouts?.length || 0) > 0;

    if (!isKnown && !meaningful) continue;
    if (isKnown && prevDay && JSON.stringify(prevDay) === JSON.stringify(nextDay)) continue;

    const dayPath = `users/${uid}/days/${dateId}`;
    const dayRef = doc(db, 'users', uid, 'days', dateId);
    const mutable = buildDayMutablePayload(uid, dateId, nextDay);
    try {
      if (!isKnown) {
        const batch = writeBatch(db);
        batch.set(dayRef, { ...mutable, createdAt: serverTimestamp() });
        await batch.commit();
        knownDocs.days.add(dateId);
      } else {
        await updateDoc(dayRef, mutable);
      }
    } catch (error) {
      handleFirestoreError(
        error,
        isKnown ? OperationType.UPDATE : OperationType.CREATE,
        dayPath,
      );
    }
  }

  // 3. Weight logs
  if (!prevState || JSON.stringify(prevState.weightLogs) !== JSON.stringify(nextState.weightLogs)) {
    const entries = buildWeightDocEntries(nextState.weightLogs);
    const desiredIds = new Set(entries.map((e) => e.docId));

    for (const existingId of Array.from(knownDocs.weightLogs)) {
      if (!desiredIds.has(existingId)) {
        const delPath = `users/${uid}/weightLogs/${existingId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'weightLogs', existingId));
          knownDocs.weightLogs.delete(existingId);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, delPath);
        }
      }
    }

    for (const entry of entries) {
      const isKnown = knownDocs.weightLogs.has(entry.docId);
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
      try {
        if (!isKnown) {
          const batch = writeBatch(db);
          batch.set(ref, { ...mutable, createdAt: serverTimestamp() });
          await batch.commit();
          knownDocs.weightLogs.add(entry.docId);
        } else {
          await updateDoc(ref, mutable);
        }
      } catch (error) {
        handleFirestoreError(
          error,
          isKnown ? OperationType.UPDATE : OperationType.CREATE,
          docPath,
        );
      }
    }
  }

  // 4. Custom foods
  if (!prevState || JSON.stringify(prevState.customFoods) !== JSON.stringify(nextState.customFoods)) {
    const foodMap = new Map<string, FoodCatalogItem>();
    nextState.customFoods.forEach((f) => {
      const fid = sanitizeFirestoreId(f.id, 'food');
      foodMap.set(fid, { ...f, id: fid });
    });

    for (const existingId of Array.from(knownDocs.customFoods)) {
      if (!foodMap.has(existingId)) {
        const delPath = `users/${uid}/customFoods/${existingId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'customFoods', existingId));
          knownDocs.customFoods.delete(existingId);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, delPath);
        }
      }
    }

    for (const [foodId, food] of foodMap.entries()) {
      const prevFood = prevState?.customFoods.find(
        (p) => sanitizeFirestoreId(p.id, 'food') === foodId,
      );
      const isKnown = knownDocs.customFoods.has(foodId);
      if (isKnown && prevFood && JSON.stringify(prevFood) === JSON.stringify(food)) continue;

      const docPath = `users/${uid}/customFoods/${foodId}`;
      const ref = doc(db, 'users', uid, 'customFoods', foodId);
      const mutable = buildCustomFoodPayload(uid, foodId, food);
      try {
        if (!isKnown) {
          const batch = writeBatch(db);
          batch.set(ref, { ...mutable, createdAt: serverTimestamp() });
          await batch.commit();
          knownDocs.customFoods.add(foodId);
        } else {
          await updateDoc(ref, mutable);
        }
      } catch (error) {
        handleFirestoreError(
          error,
          isKnown ? OperationType.UPDATE : OperationType.CREATE,
          docPath,
        );
      }
    }
  }

  // 5. Favorite meals
  if (
    !prevState ||
    JSON.stringify(prevState.favoriteMeals) !== JSON.stringify(nextState.favoriteMeals)
  ) {
    const mealMap = new Map<string, FavoriteMeal>();
    nextState.favoriteMeals.forEach((m) => {
      const mid = sanitizeFirestoreId(m.id, 'fav');
      if (Array.isArray(m.items) && m.items.length > 0) {
        mealMap.set(mid, { ...m, id: mid });
      }
    });

    for (const existingId of Array.from(knownDocs.favoriteMeals)) {
      if (!mealMap.has(existingId)) {
        const delPath = `users/${uid}/favoriteMeals/${existingId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'favoriteMeals', existingId));
          knownDocs.favoriteMeals.delete(existingId);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, delPath);
        }
      }
    }

    for (const [mealId, fav] of mealMap.entries()) {
      const prevMeal = prevState?.favoriteMeals.find(
        (p) => sanitizeFirestoreId(p.id, 'fav') === mealId,
      );
      const isKnown = knownDocs.favoriteMeals.has(mealId);
      if (isKnown && prevMeal && JSON.stringify(prevMeal) === JSON.stringify(fav)) continue;

      const mutable = buildFavoriteMealPayload(uid, mealId, fav);
      if (!mutable) continue;
      const docPath = `users/${uid}/favoriteMeals/${mealId}`;
      const ref = doc(db, 'users', uid, 'favoriteMeals', mealId);
      try {
        if (!isKnown) {
          const batch = writeBatch(db);
          batch.set(ref, { ...mutable, createdAt: serverTimestamp() });
          await batch.commit();
          knownDocs.favoriteMeals.add(mealId);
        } else {
          await updateDoc(ref, mutable);
        }
      } catch (error) {
        handleFirestoreError(
          error,
          isKnown ? OperationType.UPDATE : OperationType.CREATE,
          docPath,
        );
      }
    }
  }

  // 6. Body measurements
  if (
    !prevState ||
    JSON.stringify(prevState.bodyMeasurements) !== JSON.stringify(nextState.bodyMeasurements)
  ) {
    const measMap = new Map<string, BodyMeasurementLog>();
    nextState.bodyMeasurements.forEach((m) => {
      const mid = sanitizeFirestoreId(m.id, 'meas');
      measMap.set(mid, { ...m, id: mid });
    });

    for (const existingId of Array.from(knownDocs.bodyMeasurements)) {
      if (!measMap.has(existingId)) {
        const delPath = `users/${uid}/bodyMeasurements/${existingId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'bodyMeasurements', existingId));
          knownDocs.bodyMeasurements.delete(existingId);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, delPath);
        }
      }
    }

    for (const [entryId, meas] of measMap.entries()) {
      const prevMeas = prevState?.bodyMeasurements.find(
        (p) => sanitizeFirestoreId(p.id, 'meas') === entryId,
      );
      const isKnown = knownDocs.bodyMeasurements.has(entryId);
      if (isKnown && prevMeas && JSON.stringify(prevMeas) === JSON.stringify(meas)) continue;

      const mutable = buildBodyMeasurementPayload(uid, entryId, meas);
      if (!mutable) continue;
      const docPath = `users/${uid}/bodyMeasurements/${entryId}`;
      const ref = doc(db, 'users', uid, 'bodyMeasurements', entryId);
      try {
        if (!isKnown) {
          const batch = writeBatch(db);
          batch.set(ref, { ...mutable, createdAt: serverTimestamp() });
          await batch.commit();
          knownDocs.bodyMeasurements.add(entryId);
        } else {
          await updateDoc(ref, mutable);
        }
      } catch (error) {
        handleFirestoreError(
          error,
          isKnown ? OperationType.UPDATE : OperationType.CREATE,
          docPath,
        );
      }
    }
  }

  // 7. Shopping list items
  if (
    !prevState ||
    JSON.stringify(prevState.shoppingList) !== JSON.stringify(nextState.shoppingList)
  ) {
    const shopMap = new Map<string, ShoppingListItem>();
    nextState.shoppingList.slice(0, 120).forEach((item) => {
      const sid = sanitizeFirestoreId(item.id, 'shop');
      shopMap.set(sid, { ...item, id: sid });
    });

    for (const existingId of Array.from(knownDocs.shoppingItems)) {
      if (!shopMap.has(existingId)) {
        const delPath = `users/${uid}/shoppingItems/${existingId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'shoppingItems', existingId));
          knownDocs.shoppingItems.delete(existingId);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, delPath);
        }
      }
    }

    for (const [itemId, item] of shopMap.entries()) {
      const prevItem = prevState?.shoppingList.find(
        (p) => sanitizeFirestoreId(p.id, 'shop') === itemId,
      );
      const isKnown = knownDocs.shoppingItems.has(itemId);
      if (isKnown && prevItem && JSON.stringify(prevItem) === JSON.stringify(item)) continue;

      const mutable = buildShoppingItemPayload(uid, itemId, item);
      if (!mutable) continue;
      const docPath = `users/${uid}/shoppingItems/${itemId}`;
      const ref = doc(db, 'users', uid, 'shoppingItems', itemId);
      try {
        if (!isKnown) {
          const batch = writeBatch(db);
          batch.set(ref, { ...mutable, createdAt: serverTimestamp() });
          await batch.commit();
          knownDocs.shoppingItems.add(itemId);
        } else {
          await updateDoc(ref, mutable);
        }
      } catch (error) {
        handleFirestoreError(
          error,
          isKnown ? OperationType.UPDATE : OperationType.CREATE,
          docPath,
        );
      }
    }
  }

  // 8. Weekly plan items
  if (
    !prevState ||
    JSON.stringify(prevState.weeklyPlan) !== JSON.stringify(nextState.weeklyPlan)
  ) {
    const wpMap = new Map<string, WeeklyPlanItem>();
    (nextState.weeklyPlan || []).slice(0, 200).forEach((item) => {
      const wid = sanitizeFirestoreId(item.id, 'wp');
      wpMap.set(wid, { ...item, id: wid });
    });

    for (const existingId of Array.from(knownDocs.weeklyPlanItems)) {
      if (!wpMap.has(existingId)) {
        const delPath = `users/${uid}/weeklyPlanItems/${existingId}`;
        try {
          await deleteDoc(doc(db, 'users', uid, 'weeklyPlanItems', existingId));
          knownDocs.weeklyPlanItems.delete(existingId);
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, delPath);
        }
      }
    }

    for (const [itemId, wpItem] of wpMap.entries()) {
      const prevWp = prevState?.weeklyPlan.find(
        (p) => sanitizeFirestoreId(p.id, 'wp') === itemId,
      );
      const isKnown = knownDocs.weeklyPlanItems.has(itemId);
      if (isKnown && prevWp && JSON.stringify(prevWp) === JSON.stringify(wpItem)) continue;

      const mutable = buildWeeklyPlanItemPayload(uid, itemId, wpItem);
      if (!mutable) continue;
      const docPath = `users/${uid}/weeklyPlanItems/${itemId}`;
      const ref = doc(db, 'users', uid, 'weeklyPlanItems', itemId);
      try {
        if (!isKnown) {
          const batch = writeBatch(db);
          batch.set(ref, { ...mutable, createdAt: serverTimestamp() });
          await batch.commit();
          knownDocs.weeklyPlanItems.add(itemId);
        } else {
          await updateDoc(ref, mutable);
        }
      } catch (error) {
        handleFirestoreError(
          error,
          isKnown ? OperationType.UPDATE : OperationType.CREATE,
          docPath,
        );
      }
    }
  }
}

export interface RemotePatchCallbacks {
  onPatchFromCloud: (updater: (prev: AppState) => AppState) => void;
  knownDocs: CloudKnownDocs;
  onSyncError: (message: string) => void;
}

export function subscribeToCloudState(
  user: User,
  callbacks: RemotePatchCallbacks,
): () => void {
  const uid = user.uid;
  const unsubscribers: Unsubscribe[] = [];

  const handleSnapshotError = (err: unknown, op: OperationType, path: string) => {
    if (isQuotaExceededError(err)) {
      callbacks.onSyncError(
        'Cota gratuita diária do Firestore excedida. O sincronismo será retomado amanhã.',
      );
      return;
    }
    handleFirestoreError(err, op, path);
  };

  unsubscribers.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.metadata.hasPendingWrites || !snap.exists()) return;
        callbacks.knownDocs.userExists = true;
        const data = snap.data() as Partial<AppState>;
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({
            ...prev,
            onboardingCompleted:
              data.onboardingCompleted !== undefined
                ? Boolean(data.onboardingCompleted)
                : prev.onboardingCompleted,
            profile: data.profile ? { ...prev.profile, ...data.profile } : prev.profile,
            reminder: data.reminder ? { ...prev.reminder, ...data.reminder } : prev.reminder,
            fasting: data.fasting ? { ...prev.fasting, ...data.fasting } : prev.fasting,
            selectedDate:
              typeof data.selectedDate === 'string' && ISO_DATE_RE.test(data.selectedDate)
                ? data.selectedDate
                : prev.selectedDate,
            waterPresets: Array.isArray(data.waterPresets) ? data.waterPresets : prev.waterPresets,
            supplements: Array.isArray(data.supplements) ? data.supplements : prev.supplements,
          }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.GET, `users/${uid}`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'days'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const nextDays: Record<string, DayData> = {};
        callbacks.knownDocs.days.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.days.add(docSnap.id);
          const d = docSnap.data() as Partial<DayData>;
          nextDays[docSnap.id] = {
            water: Math.max(0, Number(d.water) || 0),
            foods: Array.isArray(d.foods) ? d.foods : [],
            takenSupplements: Array.isArray(d.takenSupplements) ? d.takenSupplements : [],
            workouts: Array.isArray(d.workouts) ? d.workouts : [],
          };
        });
        callbacks.onPatchFromCloud((prev) => {
          const merged: Record<string, DayData> = { ...prev.days, ...nextDays };
          return normalizeParsedAppState({ ...prev, days: merged });
        });
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/days`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'weightLogs'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const list: Array<WeightLog & { sortOrder: number }> = [];
        callbacks.knownDocs.weightLogs.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.weightLogs.add(docSnap.id);
          const w = docSnap.data() as Partial<WeightLog & { sortOrder?: number }>;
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
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({
            ...prev,
            weightLogs: list.map(({ date, weight, note }) => ({ date, weight, note })),
          }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/weightLogs`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'customFoods'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const foods: FoodCatalogItem[] = [];
        callbacks.knownDocs.customFoods.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.customFoods.add(docSnap.id);
          const f = docSnap.data() as FoodCatalogItem;
          if (f && f.name) foods.push(f);
        });
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({ ...prev, customFoods: foods }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/customFoods`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'favoriteMeals'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const meals: FavoriteMeal[] = [];
        callbacks.knownDocs.favoriteMeals.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.favoriteMeals.add(docSnap.id);
          const m = docSnap.data() as FavoriteMeal;
          if (m && m.name && Array.isArray(m.items)) meals.push(m);
        });
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({ ...prev, favoriteMeals: meals }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/favoriteMeals`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'bodyMeasurements'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const meas: BodyMeasurementLog[] = [];
        callbacks.knownDocs.bodyMeasurements.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.bodyMeasurements.add(docSnap.id);
          const m = docSnap.data() as BodyMeasurementLog;
          if (m && typeof m.date === 'string') meas.push({ ...m, id: docSnap.id });
        });
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({ ...prev, bodyMeasurements: meas }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/bodyMeasurements`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'shoppingItems'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const items: ShoppingListItem[] = [];
        callbacks.knownDocs.shoppingItems.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.shoppingItems.add(docSnap.id);
          const s = docSnap.data() as ShoppingListItem;
          if (s && s.name) items.push({ ...s, id: docSnap.id });
        });
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({ ...prev, shoppingList: items }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/shoppingItems`),
    ),
  );

  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'weeklyPlanItems'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const items: WeeklyPlanItem[] = [];
        callbacks.knownDocs.weeklyPlanItems.clear();
        snap.forEach((docSnap) => {
          callbacks.knownDocs.weeklyPlanItems.add(docSnap.id);
          const w = docSnap.data() as WeeklyPlanItem;
          if (w && w.name) items.push({ ...w, id: docSnap.id });
        });
        callbacks.onPatchFromCloud((prev) =>
          normalizeParsedAppState({ ...prev, weeklyPlan: items }),
        );
      },
      (err) => handleSnapshotError(err, OperationType.LIST, `users/${uid}/weeklyPlanItems`),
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
      await updateDoc(photoRef, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(photoRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/progressPhotos/${photoId}`);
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
