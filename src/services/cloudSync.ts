import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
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
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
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
  DayData,
  FavoriteMeal,
  FoodCatalogItem,
  FoodUnit,
  GoalKey,
  LoggedFoodItem,
  MealCategory,
  SupplementItem,
  UserProfile,
  WaterPreset,
  WeightLog,
} from '../types/nutriflow';
import {
  DEFAULT_WATER_PRESETS,
  getTodayISO,
  normalizeParsedAppState,
  normalizeSearchText,
} from '../utils/calculations';
import { isRunningInCapacitorNative } from '../utils/notifications';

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
  };
  const targetWeight = Number(profile.targetWeight);
  if (Number.isFinite(targetWeight) && targetWeight >= 20 && targetWeight <= 400) {
    result.targetWeight = Math.round(targetWeight * 10) / 10;
  }
  return result;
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
  return {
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
}

function buildDayMutablePayload(uid: string, dateId: string, day: DayData): Record<string, unknown> {
  const foods = (Array.isArray(day.foods) ? day.foods : [])
    .slice(0, 120)
    .map((item, idx) => sanitizeLoggedFood(item, idx))
    .filter((item): item is LoggedFoodItem => Boolean(item));
  const takenSupplements = (Array.isArray(day.takenSupplements) ? day.takenSupplements : [])
    .slice(0, 30)
    .map((id, idx) => sanitizeFirestoreId(id, `sup_${idx}`));

  return {
    ownerId: uid,
    date: dateId,
    water: Math.round(clampNum(day.water, 0, 0, 50000)),
    foods,
    takenSupplements,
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

export interface CloudKnownDocs {
  userExists: boolean;
  days: Set<string>;
  weightLogs: Set<string>;
  customFoods: Set<string>;
  favoriteMeals: Set<string>;
}

export function createEmptyKnownDocs(): CloudKnownDocs {
  return {
    userExists: false,
    days: new Set<string>(),
    weightLogs: new Set<string>(),
    customFoods: new Set<string>(),
    favoriteMeals: new Set<string>(),
  };
}

export interface SignInGoogleResult {
  user?: User;
  cancelled?: boolean;
  errorMessage?: string;
}

export async function signInWithGoogleAccount(): Promise<SignInGoogleResult> {
  if (isRunningInCapacitorNative()) {
    try {
      const nativeResult = await FirebaseAuthentication.signInWithGoogle({
        skipNativeAuth: true,
      });
      const idToken = nativeResult.credential?.idToken;
      if (!idToken) {
        return {
          errorMessage:
            'Não foi possível obter o token Google no aparelho. Verifique se o google-services.json e a chave SHA-1 estão configurados no Firebase.',
        };
      }
      const credential = GoogleAuthProvider.credential(idToken);
      const userCred = await signInWithCredential(auth, credential);
      if (!userCred.user.emailVerified) {
        await FirebaseAuthentication.signOut().catch(() => {});
        await signOut(auth).catch(() => {});
        return {
          errorMessage: 'Sua conta Google precisa estar com o e-mail verificado para sincronizar.',
        };
      }
      return { user: userCred.user };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error ?? '');
      const lower = msg.toLowerCase();

      if (
        lower.includes('cancel') ||
        lower.includes('dismiss') ||
        lower.includes('aborted')
      ) {
        return { cancelled: true };
      }
      if (lower.includes('no credentials available') || lower.includes('nocredentialexception')) {
        return {
          errorMessage:
            'Nenhuma conta Google disponível ou chave SHA-1 não autorizada no Firebase para este APK.',
        };
      }
      if (lower.includes('developer_error') || lower.includes('10:')) {
        return {
          errorMessage:
            'Configuração pendente no Firebase Console (SHA-1 ou google-services.json do pacote com.nutriflow.app).',
        };
      }
      if (lower.includes('network') || lower.includes('timeout')) {
        return {
          errorMessage: 'Sem conexão com a internet para entrar com Google.',
        };
      }
      return {
        errorMessage:
          'Não foi possível concluir o login nativo com Google. Confirme se o google-services.json e o SHA-1 foram adicionados ao APK.',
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
          'O login pop-up do Google não é suportado neste ambiente. Use o APK compilado com login nativo ou o navegador.',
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
  if (isRunningInCapacitorNative()) {
    await FirebaseAuthentication.signOut().catch(() => {});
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
      (localDay.takenSupplements?.length || 0) > 0;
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

    const supSet = new Set<string>([
      ...(cloudDay.takenSupplements || []),
      ...(localDay.takenSupplements || []),
    ]);

    mergedDays[iso] = {
      water: Math.max(Number(cloudDay.water) || 0, Number(localDay.water) || 0),
      foods: Array.from(foodMap.values()),
      takenSupplements: Array.from(supSet),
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

  const useCloudProfile = cloud.onboardingCompleted || !local.onboardingCompleted;

  return normalizeParsedAppState({
    onboardingCompleted: cloud.onboardingCompleted || local.onboardingCompleted,
    profile: useCloudProfile ? cloud.profile : local.profile,
    reminder: useCloudProfile ? cloud.reminder : local.reminder,
    selectedDate: useCloudProfile ? cloud.selectedDate : local.selectedDate,
    waterPresets:
      useCloudProfile && cloud.waterPresets.length > 0
        ? cloud.waterPresets
        : local.waterPresets,
    supplements: Array.from(supplementMap.values()),
    days: mergedDays,
    weightLogs: combinedWeights,
    customFoods: Array.from(customFoodMap.values()),
    favoriteMeals: Array.from(favMap.values()),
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
  const foodsPath = `users/${uid}/customFoods`;
  const favPath = `users/${uid}/favoriteMeals`;

  let daysSnap;
  let weightsSnap;
  let foodsSnap;
  let favsSnap;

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

  const cloudDays: Record<string, DayData> = {};
  daysSnap.forEach((docSnap) => {
    knownDocs.days.add(docSnap.id);
    const d = docSnap.data() as Partial<DayData>;
    cloudDays[docSnap.id] = {
      water: Math.max(0, Number(d.water) || 0),
      foods: Array.isArray(d.foods) ? d.foods : [],
      takenSupplements: Array.isArray(d.takenSupplements) ? d.takenSupplements : [],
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

  const cloudState = normalizeParsedAppState({
    onboardingCompleted: userData.onboardingCompleted,
    profile: userData.profile,
    reminder: userData.reminder,
    selectedDate: userData.selectedDate,
    waterPresets: userData.waterPresets,
    supplements: userData.supplements,
    days: cloudDays,
    weightLogs: weightDocs.map(({ date, weight, note }) => ({ date, weight, note })),
    customFoods: cloudCustomFoods,
    favoriteMeals: cloudFavoriteMeals,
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
      (nextDay.takenSupplements?.length || 0) > 0;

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

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}
