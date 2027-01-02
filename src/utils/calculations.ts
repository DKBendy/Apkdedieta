import { FOOD_CATALOG, GOAL_CONFIG, MEAL_CATEGORIES } from '../data/foods';
import type {
  AppState,
  BodyMeasurementLog,
  BottleSizeMl,
  DayData,
  FastingState,
  FavoriteMeal,
  FoodCatalogItem,
  FoodCategoryFilter,
  FoodUnit,
  LoggedFoodItem,
  MealCategory,
  NutritionTargets,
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

export const STORAGE_KEY = 'nutriflow_data_v1';

export const BOTTLE_SIZE_OPTIONS = [500, 750, 1000] as const;

export function normalizeBottleSizeMl(val: unknown): BottleSizeMl {
  const num = Number(val);
  if (num === 750) return 750;
  if (num === 1000) return 1000;
  return 500;
}

export const WHEY_DOSE_CALORIES = 125;
export const WHEY_DOSE_PROTEIN_G = 21;
export const WHEY_DOSE_WATER_ML = 300;
export const CREATINE_DOSE_WATER_ML = 200;

export function isWheySupplementName(name: string): boolean {
  return normalizeSearchText(name).includes('whey');
}

export function isCreatineSupplementName(name: string): boolean {
  return normalizeSearchText(name).includes('creatina');
}

export function getSupplementSecondDoseId(baseId: string): string {
  return `${baseId.slice(0, 124)}__d2`;
}

export function getSupplementAutoWaterMl(supplementName: string): number {
  if (isWheySupplementName(supplementName)) return WHEY_DOSE_WATER_ML;
  if (isCreatineSupplementName(supplementName)) return CREATINE_DOSE_WATER_ML;
  return 0;
}

export interface SupplementChecklistEntry {
  doseId: string;
  baseId: string;
  name: string;
  displayName: string;
  dose: string;
  timeHint?: string;
  isWhey: boolean;
  doseNumber: 1 | 2 | null;
  autoWaterMl: number;
  autoCalories: number;
  autoProteinG: number;
}

export function expandSupplementChecklist(
  supplements: SupplementItem[],
): SupplementChecklistEntry[] {
  const entries: SupplementChecklistEntry[] = [];
  for (const sup of supplements) {
    if (isWheySupplementName(sup.name)) {
      const wheySubtitle = '125 kcal · 21g prot · +300 ml';
      entries.push(
        {
          doseId: sup.id,
          baseId: sup.id,
          name: sup.name,
          displayName: `${sup.name} — Dose 1`,
          dose: wheySubtitle,
          timeHint: sup.timeHint,
          isWhey: true,
          doseNumber: 1,
          autoWaterMl: WHEY_DOSE_WATER_ML,
          autoCalories: WHEY_DOSE_CALORIES,
          autoProteinG: WHEY_DOSE_PROTEIN_G,
        },
        {
          doseId: getSupplementSecondDoseId(sup.id),
          baseId: sup.id,
          name: sup.name,
          displayName: `${sup.name} — Dose 2`,
          dose: wheySubtitle,
          timeHint: sup.timeHint,
          isWhey: true,
          doseNumber: 2,
          autoWaterMl: WHEY_DOSE_WATER_ML,
          autoCalories: WHEY_DOSE_CALORIES,
          autoProteinG: WHEY_DOSE_PROTEIN_G,
        },
      );
    } else {
      entries.push({
        doseId: sup.id,
        baseId: sup.id,
        name: sup.name,
        displayName: sup.name,
        dose: sup.dose,
        timeHint: sup.timeHint,
        isWhey: false,
        doseNumber: null,
        autoWaterMl: getSupplementAutoWaterMl(sup.name),
        autoCalories: 0,
        autoProteinG: 0,
      });
    }
  }
  return entries;
}

export function countWheyFoodDoses(foods: LoggedFoodItem[]): number {
  let count = 0;
  for (const f of foods) {
    if (!isWheySupplementName(f?.name || '')) continue;
    if (f.unit === 'un') {
      count += Math.max(1, Math.round(Number(f.quantity) || 1));
    } else if (f.unit === 'g') {
      const q = Number(f.quantity) || 30;
      count += Math.max(1, Math.round(q / 30));
    } else {
      count += 1;
    }
  }
  return count;
}

export function getCheckedWheyDosesCount(
  takenSupplements: string[] | undefined,
  supplements: SupplementItem[],
): number {
  const takenSet = new Set(Array.isArray(takenSupplements) ? takenSupplements : []);
  let dosesCount = 0;
  for (const sup of supplements) {
    if (!isWheySupplementName(sup.name)) continue;
    if (takenSet.has(sup.id)) dosesCount += 1;
    if (takenSet.has(getSupplementSecondDoseId(sup.id))) dosesCount += 1;
  }
  return dosesCount;
}

export function getDayWheySupplementExtras(
  day: DayData | undefined,
  supplements: SupplementItem[],
): { dosesCount: number; extraDoses: number; calories: number; protein: number } {
  if (!day) {
    return { dosesCount: 0, extraDoses: 0, calories: 0, protein: 0 };
  }
  const dosesCount = getCheckedWheyDosesCount(day.takenSupplements, supplements);
  if (dosesCount === 0) {
    return { dosesCount: 0, extraDoses: 0, calories: 0, protein: 0 };
  }
  const foods = Array.isArray(day.foods) ? day.foods : [];
  const foodWheyCount = countWheyFoodDoses(foods);
  const extraDoses = Math.max(0, dosesCount - foodWheyCount);
  return {
    dosesCount,
    extraDoses,
    calories: extraDoses * WHEY_DOSE_CALORIES,
    protein: extraDoses * WHEY_DOSE_PROTEIN_G,
  };
}

export interface PendingWheySummary {
  dosesCount: number;
  proteinG: number;
  calories: number;
}

export function getPendingWheySummary(
  day: DayData | undefined,
  supplements: SupplementItem[],
): PendingWheySummary {
  const wheyEntries = expandSupplementChecklist(supplements).filter((entry) => entry.isWhey);
  if (wheyEntries.length === 0) {
    return { dosesCount: 0, proteinG: 0, calories: 0 };
  }
  const takenSet = new Set(Array.isArray(day?.takenSupplements) ? day.takenSupplements : []);
  const pendingEntries = wheyEntries.filter((entry) => !takenSet.has(entry.doseId));
  if (pendingEntries.length === 0) {
    return { dosesCount: 0, proteinG: 0, calories: 0 };
  }
  const checkedCount = wheyEntries.length - pendingEntries.length;
  const foods = Array.isArray(day?.foods) ? day.foods : [];
  const foodWheyCount = countWheyFoodDoses(foods);
  const alreadyCoveredPending = Math.max(0, foodWheyCount - checkedCount);
  const effectivePending = pendingEntries.slice(alreadyCoveredPending);
  if (effectivePending.length === 0) {
    return { dosesCount: 0, proteinG: 0, calories: 0 };
  }
  const proteinG = effectivePending.reduce(
    (sum, entry) =>
      sum + (Number(entry.autoProteinG) > 0 ? Number(entry.autoProteinG) : WHEY_DOSE_PROTEIN_G),
    0,
  );
  const calories = effectivePending.reduce(
    (sum, entry) =>
      sum + (Number(entry.autoCalories) > 0 ? Number(entry.autoCalories) : WHEY_DOSE_CALORIES),
    0,
  );
  return {
    dosesCount: effectivePending.length,
    proteinG: Math.round(proteinG * 10) / 10,
    calories: Math.round(calories),
  };
}

export interface RecentFoodShortcut {
  key: string;
  name: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function getRecentFoodShortcuts(
  days: Record<string, DayData> | undefined,
  limit = 6,
): RecentFoodShortcut[] {
  if (!days || typeof days !== 'object' || limit <= 0) return [];
  const seen = new Set<string>();
  const result: RecentFoodShortcut[] = [];
  const sortedDates = Object.keys(days).sort((a, b) => b.localeCompare(a));

  for (const iso of sortedDates) {
    const dayFoods = days[iso]?.foods;
    if (!Array.isArray(dayFoods) || dayFoods.length === 0) continue;
    for (let i = dayFoods.length - 1; i >= 0; i--) {
      const food = dayFoods[i];
      if (!food || typeof food.name !== 'string') continue;
      const cleanName = food.name.trim();
      if (!cleanName) continue;
      const quantity = Number(food.quantity);
      const calories = Number(food.calories);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      if (!Number.isFinite(calories) || calories <= 0) continue;
      const unit: FoodUnit =
        food.unit === 'un' || food.unit === 'ml' || food.unit === 'g' ? food.unit : 'g';
      const key = normalizeSearchText(cleanName);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const rawProtein = Number(food.protein);
      const rawCarbs = Number(food.carbs);
      const rawFat = Number(food.fat);
      result.push({
        key,
        name: cleanName,
        quantity,
        unit,
        calories: Math.round(calories),
        protein: Number.isFinite(rawProtein) && rawProtein >= 0 ? rawProtein : 0,
        carbs: Number.isFinite(rawCarbs) && rawCarbs >= 0 ? rawCarbs : 0,
        fat: Number.isFinite(rawFat) && rawFat >= 0 ? rawFat : 0,
      });
      if (result.length >= limit) return result;
    }
  }
  return result;
}

export interface SourceMealSummary {
  meal: MealCategory;
  label: string;
  count: number;
  calories: number;
}

export function getSourceMealSummaries(
  dayFoods: LoggedFoodItem[] | undefined,
): SourceMealSummary[] {
  const foods = Array.isArray(dayFoods) ? dayFoods : [];
  return MEAL_CATEGORIES.map((m) => {
    const items = foods.filter((f) => f && f.meal === m.value);
    const totalKcal = items.reduce((sum, item) => {
      const kcal = Number(item.calories);
      return sum + (Number.isFinite(kcal) && kcal > 0 ? kcal : 0);
    }, 0);
    return {
      meal: m.value,
      label: m.label,
      count: items.length,
      calories: Math.round(totalKcal),
    };
  });
}

export function resolveSmartSourceMeal(
  dayFoods: LoggedFoodItem[] | undefined,
  preferredMeal: MealCategory,
): {
  selectedMeal: MealCategory;
  hasAnyItems: boolean;
  summaries: SourceMealSummary[];
} {
  const summaries = getSourceMealSummaries(dayFoods);
  const preferredSummary = summaries.find((s) => s.meal === preferredMeal && s.count > 0);
  if (preferredSummary) {
    return {
      selectedMeal: preferredSummary.meal,
      hasAnyItems: true,
      summaries,
    };
  }
  const firstNonEmpty = summaries.find((s) => s.count > 0);
  if (firstNonEmpty) {
    return {
      selectedMeal: firstNonEmpty.meal,
      hasAnyItems: true,
      summaries,
    };
  }
  return {
    selectedMeal: preferredMeal,
    hasAnyItems: false,
    summaries,
  };
}

export const DEFAULT_WATER_PRESETS: WaterPreset[] = [
  { ml: 200, label: 'Copo' },
  { ml: 300, label: 'Caneca' },
  { ml: 500, label: 'Garrafa' },
];

export interface WorkoutPresetMeta {
  category: WorkoutCategory;
  label: string;
  met: number;
  defaultDurationMin: number;
}

export const WORKOUT_PRESETS: WorkoutPresetMeta[] = [
  { category: 'musculacao', label: 'Musculação', met: 5.0, defaultDurationMin: 50 },
  { category: 'caminhada', label: 'Caminhada', met: 3.5, defaultDurationMin: 40 },
  { category: 'corrida', label: 'Corrida', met: 8.5, defaultDurationMin: 30 },
  { category: 'ciclismo', label: 'Ciclismo / Bike', met: 6.8, defaultDurationMin: 45 },
  { category: 'hiit', label: 'HIIT / Funcional', met: 8.0, defaultDurationMin: 25 },
  { category: 'futebol', label: 'Futebol / Esporte', met: 7.5, defaultDurationMin: 60 },
  { category: 'natacao', label: 'Natação', met: 7.0, defaultDurationMin: 40 },
  { category: 'outro', label: 'Outro Treino', met: 4.5, defaultDurationMin: 30 },
];

export const WEEKDAY_ORDER_BR: Array<{ index: WeekdayIndex; short: string; full: string }> = [
  { index: 1, short: 'Seg', full: 'Segunda-feira' },
  { index: 2, short: 'Ter', full: 'Terça-feira' },
  { index: 3, short: 'Qua', full: 'Quarta-feira' },
  { index: 4, short: 'Qui', full: 'Quinta-feira' },
  { index: 5, short: 'Sex', full: 'Sexta-feira' },
  { index: 6, short: 'Sáb', full: 'Sábado' },
  { index: 0, short: 'Dom', full: 'Domingo' },
];

export function estimateWorkoutCalories(
  category: WorkoutCategory,
  durationMin: number,
  weightKg: number,
): number {
  const preset = WORKOUT_PRESETS.find((w) => w.category === category) || WORKOUT_PRESETS[0];
  const safeWeight = Math.max(30, Math.min(250, Number(weightKg) || 70));
  const safeMins = Math.max(1, Math.min(600, Number(durationMin) || 30));
  // kcal ≈ MET * peso(kg) * duração(h)
  return Math.max(5, Math.round(preset.met * safeWeight * (safeMins / 60)));
}

export function getWeekdayIndexFromISO(isoDate: string): WeekdayIndex {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return new Date().getDay() as WeekdayIndex;
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.getDay() as WeekdayIndex;
}

export function formatLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return formatLocalDateISO(new Date());
}

export function formatDateBR(isoDate?: string): string {
  if (!isoDate) return '--/--/----';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function getOffsetDateISO(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return getTodayISO();
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  d.setDate(d.getDate() + deltaDays);
  return formatLocalDateISO(d);
}

export function getPreviousDateISO(isoDate: string): string {
  return getOffsetDateISO(isoDate, -1);
}

export function getDefaultState(): AppState {
  const today = getTodayISO();
  return {
    onboardingCompleted: false,
    profile: {
      name: '',
      sex: 'male',
      age: 25,
      weight: 70,
      height: 170,
      activity: 1.55,
      goal: 'maintain',
      waterTarget: 2450,
      bottleSizeMl: 500,
      workoutCalorieCredit: false,
    },
    reminder: {
      enabled: false,
      intervalMinutes: 60,
      quietHoursEnabled: true,
      startHour: 7,
      endHour: 22,
    },
    fasting: {
      isFasting: false,
      protocolHours: 16,
      startedAt: 0,
      lastCompletedMinutes: 0,
      lastCompletedAt: 0,
    },
    selectedDate: today,
    days: {},
    weightLogs: [],
    bodyMeasurements: [],
    customFoods: [],
    favoriteMeals: [],
    weeklyPlan: [],
    waterPresets: DEFAULT_WATER_PRESETS.map((p) => ({ ...p })),
    supplements: [],
    shoppingList: [],
  };
}

function normalizeWaterPresets(raw?: unknown): WaterPreset[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_WATER_PRESETS.map((p) => ({ ...p }));
  }
  const valid = raw
    .slice(0, 3)
    .map((item, idx) => {
      const obj = item && typeof item === 'object' ? (item as Partial<WaterPreset>) : {};
      const ml = Math.round(Number(obj.ml) || 0);
      const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim().slice(0, 18) : '';
      if (ml >= 50 && ml <= 3000) {
        return {
          ml,
          label: label || `${ml}ml`,
        };
      }
      return { ...DEFAULT_WATER_PRESETS[idx] };
    });
  while (valid.length < 3) {
    valid.push({ ...DEFAULT_WATER_PRESETS[valid.length] });
  }
  return valid;
}

export function normalizeParsedAppState(parsed: Partial<AppState>): AppState {
  const def = getDefaultState();
  const hasLegacyCustomProfile = Boolean(
    parsed.profile?.name &&
      parsed.profile.name.trim() !== '' &&
      parsed.profile.name !== 'Luiz Otávio',
  );
  const onboardingCompleted =
    parsed.onboardingCompleted !== undefined
      ? Boolean(parsed.onboardingCompleted)
      : hasLegacyCustomProfile;

  const validWorkoutCats = new Set<WorkoutCategory>([
    'musculacao',
    'corrida',
    'caminhada',
    'ciclismo',
    'hiit',
    'futebol',
    'natacao',
    'outro',
  ]);
  const validMeals = new Set<MealCategory>(['Café da Manhã', 'Almoço', 'Jantar', 'Lanches']);
  const validUnits = new Set<FoodUnit>(['g', 'un', 'ml']);
  const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
  const validIdRe = /^[a-zA-Z0-9_\-]+$/;
  const safeId = (rawId: unknown, fallback: string): string => {
    if (typeof rawId === 'string') {
      const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
      if (cleaned && validIdRe.test(cleaned)) return cleaned;
    }
    return fallback;
  };
  const clampNumber = (val: unknown, fallback: number, min: number, max: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const mergedDays: Record<string, AppState['days'][string]> = {};
  if (parsed.days && typeof parsed.days === 'object') {
    for (const [k, v] of Object.entries(parsed.days)) {
      if (!isoDateRe.test(k) || !v || typeof v !== 'object') continue;
      const workouts: WorkoutLog[] = Array.isArray(v.workouts)
        ? v.workouts
            .filter((w): w is WorkoutLog => Boolean(w && typeof w === 'object' && typeof w.name === 'string' && w.name.trim()))
            .slice(0, 20)
            .map((w, idx) => ({
              id: safeId(w.id, `wkt_${k}_${idx}`),
              name: w.name.trim().slice(0, 80),
              category: validWorkoutCats.has(w.category) ? w.category : 'outro',
              durationMin: Math.round(clampNumber(w.durationMin, 30, 1, 600)),
              caloriesBurned: Math.round(clampNumber(w.caloriesBurned, 0, 0, 5000)),
            }))
        : [];

      const foods = Array.isArray(v.foods)
        ? v.foods
            .filter((f) => Boolean(f && typeof f === 'object' && typeof f.name === 'string' && f.name.trim()))
            .slice(0, 120)
            .map((f, idx) => {
              const rawTime =
                typeof f.time === 'string' && /^\d{2}:\d{2}$/.test(f.time.trim())
                  ? f.time.trim()
                  : undefined;
              const entry: AppState['days'][string]['foods'][number] = {
                id: typeof f.id === 'string' && f.id.trim() ? f.id.trim().slice(0, 128) : `food_${k}_${idx}`,
                meal: validMeals.has(f.meal) ? f.meal : 'Lanches',
                name: f.name.trim().slice(0, 140),
                quantity: Math.round(clampNumber(f.quantity, 1, 0.01, 10000) * 100) / 100,
                unit: validUnits.has(f.unit) ? f.unit : 'g',
                calories: Math.round(clampNumber(f.calories, 0, 0, 20000)),
                protein: Math.round(clampNumber(f.protein, 0, 0, 2000) * 10) / 10,
                carbs: Math.round(clampNumber(f.carbs, 0, 0, 2000) * 10) / 10,
                fat: Math.round(clampNumber(f.fat, 0, 0, 2000) * 10) / 10,
              };
              if (rawTime) {
                entry.time = rawTime;
              }
              return entry;
            })
        : [];

      const takenSupplements = Array.isArray(v.takenSupplements)
        ? Array.from(
            new Set(
              v.takenSupplements
                .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                .map((id, idx) => safeId(id, `sup_${idx}`)),
            ),
          ).slice(0, 30)
        : [];

      mergedDays[k] = {
        water: Math.round(clampNumber(v.water, 0, 0, 50000)),
        foods,
        takenSupplements,
        workouts,
      };
    }
  }

  const rawTargetWeight = Number(parsed.profile?.targetWeight);
  const targetWeight =
    Number.isFinite(rawTargetWeight) && rawTargetWeight >= 20 && rawTargetWeight <= 400
      ? Math.round(rawTargetWeight * 10) / 10
      : undefined;

  const normalizedSupplements: SupplementItem[] = Array.isArray(parsed.supplements)
    ? parsed.supplements
        .filter((s): s is SupplementItem => Boolean(s && typeof s === 'object' && typeof s.name === 'string' && s.name.trim()))
        .slice(0, 30)
        .map((s, idx) => {
          const entry: SupplementItem = {
            id: safeId(s.id, `sup_${Date.now()}_${idx}`),
            name: s.name.trim().slice(0, 60),
            dose: typeof s.dose === 'string' ? s.dose.trim().slice(0, 40) : '',
          };
          const cleanHint = typeof s.timeHint === 'string' ? s.timeHint.trim().slice(0, 30) : '';
          if (cleanHint) {
            entry.timeHint = cleanHint;
          }
          return entry;
        })
    : [];

  const parseOptCm = (val: unknown): number | undefined => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 15 || n > 280) return undefined;
    return Math.round(n * 10) / 10;
  };

  const normalizedMeasurements: BodyMeasurementLog[] = Array.isArray(parsed.bodyMeasurements)
    ? parsed.bodyMeasurements
        .filter((m): m is BodyMeasurementLog => Boolean(m && typeof m === 'object' && typeof m.date === 'string'))
        .map((m, idx) => {
          const entry: BodyMeasurementLog = {
            id: safeId(m.id, `meas_${Date.now()}_${idx}`),
            date: isoDateRe.test(m.date) ? m.date : def.selectedDate,
            note: typeof m.note === 'string' ? m.note.trim().slice(0, 160) : '',
          };
          const waistCm = parseOptCm(m.waistCm);
          const abdomenCm = parseOptCm(m.abdomenCm);
          const hipCm = parseOptCm(m.hipCm);
          const chestCm = parseOptCm(m.chestCm);
          const armCm = parseOptCm(m.armCm);
          const thighCm = parseOptCm(m.thighCm);
          if (waistCm !== undefined) entry.waistCm = waistCm;
          if (abdomenCm !== undefined) entry.abdomenCm = abdomenCm;
          if (hipCm !== undefined) entry.hipCm = hipCm;
          if (chestCm !== undefined) entry.chestCm = chestCm;
          if (armCm !== undefined) entry.armCm = armCm;
          if (thighCm !== undefined) entry.thighCm = thighCm;
          return entry;
        })
        .filter(
          (m) =>
            m.waistCm !== undefined ||
            m.abdomenCm !== undefined ||
            m.hipCm !== undefined ||
            m.chestCm !== undefined ||
            m.armCm !== undefined ||
            m.thighCm !== undefined,
        )
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];

  const validShoppingCats = new Set<ShoppingCategory>([
    'proteinas',
    'carbos',
    'frutas_legumes',
    'laticinios',
    'outros',
  ]);

  const normalizedShoppingList: ShoppingListItem[] = Array.isArray(parsed.shoppingList)
    ? parsed.shoppingList
        .filter((item): item is ShoppingListItem => Boolean(item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim()))
        .slice(0, 120)
        .map((item, idx) => ({
          id: safeId(item.id, `shop_${idx}_${Math.random().toString(36).slice(2, 5)}`),
          name: item.name.trim().slice(0, 100),
          quantityHint: typeof item.quantityHint === 'string' ? item.quantityHint.trim().slice(0, 40) : '',
          category: validShoppingCats.has(item.category) ? item.category : 'outros',
          checked: Boolean(item.checked),
          source: item.source === 'manual' ? 'manual' : 'auto',
        }))
    : [];

  const normalizedWeeklyPlan: WeeklyPlanItem[] = Array.isArray(parsed.weeklyPlan)
    ? parsed.weeklyPlan
        .filter((item): item is WeeklyPlanItem => Boolean(item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim()))
        .slice(0, 200)
        .map((item, idx) => {
          const dayNum = Math.round(Number(item.dayOfWeek));
          const safeDay = (dayNum >= 0 && dayNum <= 6 ? dayNum : 1) as WeekdayIndex;
          return {
            id: safeId(item.id, `wp_${idx}_${Math.random().toString(36).slice(2, 6)}`),
            dayOfWeek: safeDay,
            meal: validMeals.has(item.meal) ? item.meal : 'Almoço',
            name: item.name.trim().slice(0, 140),
            quantity: Math.round(clampNumber(item.quantity, 100, 0.01, 10000) * 100) / 100,
            unit: validUnits.has(item.unit) ? item.unit : 'g',
            calories: Math.round(clampNumber(item.calories, 0, 0, 20000)),
            protein: Math.round(clampNumber(item.protein, 0, 0, 2000) * 10) / 10,
            carbs: Math.round(clampNumber(item.carbs, 0, 0, 2000) * 10) / 10,
            fat: Math.round(clampNumber(item.fat, 0, 0, 2000) * 10) / 10,
          };
        })
    : [];

  const normalizedWeightLogs: WeightLog[] = Array.isArray(parsed.weightLogs)
    ? parsed.weightLogs
        .filter((w): w is WeightLog => Boolean(w && typeof w === 'object' && Number.isFinite(Number(w.weight))))
        .map((w) => ({
          date: typeof w.date === 'string' && isoDateRe.test(w.date) ? w.date : def.selectedDate,
          weight: Math.round(clampNumber(w.weight, 70, 20, 400) * 10) / 10,
          note: typeof w.note === 'string' ? w.note.trim().slice(0, 160) : '',
        }))
        .sort((a, b) => a.date.localeCompare(b.date))
    : def.weightLogs;

  const normalizedCustomFoods: FoodCatalogItem[] = Array.isArray(parsed.customFoods)
    ? parsed.customFoods
        .filter((f): f is FoodCatalogItem => Boolean(f && typeof f === 'object' && typeof f.name === 'string' && f.name.trim()))
        .map((f, idx) => {
          const quickList = (Array.isArray(f.quick) ? f.quick : [100])
            .map((q) => clampNumber(q, 100, 0.1, 10000))
            .slice(0, 6);
          const keywords = Array.isArray(f.keywords)
            ? f.keywords
                .map((kw) => String(kw || '').trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 12)
            : [];
          return {
            id: safeId(f.id, `custom_${idx}`),
            name: f.name.trim().slice(0, 120),
            unit: validUnits.has(f.unit) ? f.unit : 'g',
            step: clampNumber(f.step, 10, 0.1, 5000),
            quick: quickList.length > 0 ? quickList : [100],
            calPer100: Math.round(clampNumber(f.calPer100, 0, 0, 2000)),
            protPer100: Math.round(clampNumber(f.protPer100, 0, 0, 500) * 10) / 10,
            carbPer100: Math.round(clampNumber(f.carbPer100, 0, 0, 500) * 10) / 10,
            fatPer100: Math.round(clampNumber(f.fatPer100, 0, 0, 500) * 10) / 10,
            keywords,
          };
        })
    : [];

  const normalizedFavoriteMeals: FavoriteMeal[] = Array.isArray(parsed.favoriteMeals)
    ? parsed.favoriteMeals
        .filter((m): m is FavoriteMeal => Boolean(m && typeof m === 'object' && typeof m.name === 'string' && m.name.trim() && Array.isArray(m.items)))
        .map((m, idx) => {
          const items = m.items
            .filter((item) => Boolean(item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim()))
            .slice(0, 40)
            .map((item) => ({
              name: item.name.trim().slice(0, 140),
              quantity: Math.round(clampNumber(item.quantity, 1, 0.01, 10000) * 100) / 100,
              unit: validUnits.has(item.unit) ? item.unit : 'g',
              calories: Math.round(clampNumber(item.calories, 0, 0, 20000)),
              protein: Math.round(clampNumber(item.protein, 0, 0, 2000) * 10) / 10,
              carbs: Math.round(clampNumber(item.carbs, 0, 0, 2000) * 10) / 10,
              fat: Math.round(clampNumber(item.fat, 0, 0, 2000) * 10) / 10,
            }));
          return {
            id: safeId(m.id, `fav_${idx}`),
            name: m.name.trim().slice(0, 100),
            defaultMeal: validMeals.has(m.defaultMeal) ? m.defaultMeal : 'Almoço',
            items,
          };
        })
        .filter((m) => m.items.length > 0)
    : [];

  const rawFasting: Partial<FastingState> =
    parsed.fasting && typeof parsed.fasting === 'object' ? parsed.fasting : {};
  const fasting: FastingState = {
    isFasting: Boolean(rawFasting.isFasting),
    protocolHours: Math.round(clampNumber(rawFasting.protocolHours, 16, 8, 36)),
    startedAt: Math.round(clampNumber(rawFasting.startedAt, 0, 0, 4102444800000)),
    lastCompletedMinutes: Math.round(clampNumber(rawFasting.lastCompletedMinutes, 0, 0, 10000)),
    lastCompletedAt: Math.round(clampNumber(rawFasting.lastCompletedAt, 0, 0, 4102444800000)),
  };

  const parseOptTarget = (val: unknown, min: number, max: number): number | undefined => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < min || n > max) return undefined;
    return Math.round(n);
  };
  const manualCalories = parseOptTarget(parsed.profile?.manualCalories, 600, 12000);
  const manualProtein = parseOptTarget(parsed.profile?.manualProtein, 20, 600);
  const manualCarbs = parseOptTarget(parsed.profile?.manualCarbs, 0, 1200);
  const manualFat = parseOptTarget(parsed.profile?.manualFat, 10, 500);
  const manualTargetsEnabled = Boolean(parsed.profile?.manualTargetsEnabled);

  const rawProfile = parsed.profile;
  const safeGoal = rawProfile?.goal && GOAL_CONFIG[rawProfile.goal] ? rawProfile.goal : def.profile.goal;
  const safeProfile: UserProfile = {
    name: typeof rawProfile?.name === 'string' ? rawProfile.name.trim().slice(0, 80) : def.profile.name,
    sex: rawProfile?.sex === 'female' ? 'female' : 'male',
    age: Math.round(clampNumber(rawProfile?.age, def.profile.age, 10, 120)),
    weight: Math.round(clampNumber(rawProfile?.weight, def.profile.weight, 20, 400) * 10) / 10,
    height: Math.round(clampNumber(rawProfile?.height, def.profile.height, 80, 260)),
    activity: clampNumber(rawProfile?.activity, def.profile.activity, 1.0, 2.5),
    goal: safeGoal,
    waterTarget: Math.round(clampNumber(rawProfile?.waterTarget, def.profile.waterTarget, 300, 15000)),
    bottleSizeMl: normalizeBottleSizeMl(rawProfile?.bottleSizeMl),
    workoutCalorieCredit: Boolean(rawProfile?.workoutCalorieCredit),
    manualTargetsEnabled,
  };
  if (targetWeight !== undefined) safeProfile.targetWeight = targetWeight;
  if (manualCalories !== undefined) safeProfile.manualCalories = manualCalories;
  if (manualProtein !== undefined) safeProfile.manualProtein = manualProtein;
  if (manualCarbs !== undefined) safeProfile.manualCarbs = manualCarbs;
  if (manualFat !== undefined) safeProfile.manualFat = manualFat;

  const rawReminder = parsed.reminder;
  const safeReminder = {
    enabled: Boolean(rawReminder?.enabled),
    intervalMinutes: Math.round(clampNumber(rawReminder?.intervalMinutes, def.reminder.intervalMinutes, 1, 1440)),
    quietHoursEnabled: rawReminder?.quietHoursEnabled !== undefined ? Boolean(rawReminder.quietHoursEnabled) : def.reminder.quietHoursEnabled,
    startHour: Math.round(clampNumber(rawReminder?.startHour, def.reminder.startHour, 0, 23)),
    endHour: Math.round(clampNumber(rawReminder?.endHour, def.reminder.endHour, 0, 23)),
  };

  return {
    onboardingCompleted,
    selectedDate:
      typeof parsed.selectedDate === 'string' && isoDateRe.test(parsed.selectedDate)
        ? parsed.selectedDate
        : def.selectedDate,
    profile: safeProfile,
    reminder: safeReminder,
    fasting,
    days: mergedDays,
    weightLogs: normalizedWeightLogs,
    bodyMeasurements: normalizedMeasurements,
    customFoods: normalizedCustomFoods,
    favoriteMeals: normalizedFavoriteMeals,
    weeklyPlan: normalizedWeeklyPlan,
    waterPresets: normalizeWaterPresets(parsed.waterPresets),
    supplements: normalizedSupplements,
    shoppingList: normalizedShoppingList,
  };
}

export function parseBackupAppState(rawJson: string): AppState {
  const parsed = JSON.parse(rawJson) as {
    app?: string;
    data?: Partial<AppState>;
  } & Partial<AppState>;

  const candidate = parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object'
    ? parsed.data
    : parsed;

  if (!candidate || typeof candidate !== 'object' || !candidate.profile || typeof candidate.profile !== 'object') {
    throw new Error('Arquivo de backup inválido: perfil não encontrado.');
  }

  const normalized = normalizeParsedAppState(candidate);
  return {
    ...normalized,
    onboardingCompleted: Boolean(normalized.profile.name?.trim()) || normalized.onboardingCompleted,
  };
}

export function loadAppState(): AppState {
  const today = getTodayISO();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const normalized = normalizeParsedAppState(parsed);
    return {
      ...normalized,
      selectedDate: today,
    };
  } catch {
    return getDefaultState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Erro ao salvar estado:', e);
  }
}

export function calculateNutritionTargets(profile: UserProfile): NutritionTargets {
  const weight = Number(profile.weight) || 70;
  const height = Number(profile.height) || 170;
  const age = Number(profile.age) || 25;
  const activity = Number(profile.activity) || 1.375;
  const goalKey = GOAL_CONFIG[profile.goal] ? profile.goal : 'maintain';
  const goalCfg = GOAL_CONFIG[goalKey];

  const baseTmb =
    profile.sex === 'female'
      ? 10 * weight + 6.25 * height - 5 * age - 161
      : 10 * weight + 6.25 * height - 5 * age + 5;

  const tmb = Math.round(Math.max(1100, baseTmb));
  const tdee = Math.round(tmb * activity);
  let targetCalories = Math.max(1200, Math.round(tdee + goalCfg.calDelta));

  let proteinGrams = Math.round(weight * goalCfg.proteinPerKg);
  let fatGrams = Math.round(weight * goalCfg.fatPerKg);

  const maxProtFatKcal = targetCalories * 0.85;
  if (proteinGrams * 4 + fatGrams * 9 > maxProtFatKcal) {
    proteinGrams = Math.round((targetCalories * 0.3) / 4);
    fatGrams = Math.round((targetCalories * 0.25) / 9);
  }

  const carbKcal = Math.max(200, targetCalories - proteinGrams * 4 - fatGrams * 9);
  let carbGrams = Math.round(carbKcal / 4);

  const isManualMacros = Boolean(profile.manualTargetsEnabled);
  if (isManualMacros) {
    if (Number.isFinite(Number(profile.manualCalories)) && Number(profile.manualCalories) >= 600) {
      targetCalories = Math.round(Number(profile.manualCalories));
    }
    if (Number.isFinite(Number(profile.manualProtein)) && Number(profile.manualProtein) >= 20) {
      proteinGrams = Math.round(Number(profile.manualProtein));
    }
    if (Number.isFinite(Number(profile.manualCarbs)) && Number(profile.manualCarbs) >= 0) {
      carbGrams = Math.round(Number(profile.manualCarbs));
    }
    if (Number.isFinite(Number(profile.manualFat)) && Number(profile.manualFat) >= 10) {
      fatGrams = Math.round(Number(profile.manualFat));
    }
  }

  const recommendedWater = Math.round((weight * 35) / 50) * 50;
  const waterTarget = Number(profile.waterTarget) || recommendedWater;

  return {
    tmb,
    tdee,
    targetCalories,
    proteinGrams,
    carbGrams,
    fatGrams,
    recommendedWater,
    waterTarget,
    goalCfg,
    isManualMacros,
  };
}

export function getBmiClassification(bmi: number): { label: string; cls: string } {
  if (bmi < 18.5) return { label: 'Abaixo do peso', cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/30' };
  if (bmi < 25) return { label: 'Peso normal', cls: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' };
  if (bmi < 30) return { label: 'Sobrepeso', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/30' };
  if (bmi < 35) return { label: 'Obesidade Grau I', cls: 'bg-orange-500/20 text-orange-300 border border-orange-500/30' };
  return { label: 'Obesidade Grau II+', cls: 'bg-rose-500/20 text-rose-300 border border-rose-500/30' };
}

export function normalizeSearchText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export interface HouseholdMeasure {
  label: string;
  value: number;
}

export function getHouseholdMeasures(
  name: string,
  unit: 'g' | 'ml' | 'un',
): HouseholdMeasure[] {
  const n = normalizeSearchText(name);

  if (unit === 'ml') {
    if (n.includes('cafe') && !n.includes('leite')) {
      return [
        { label: '1 xícara peq. (50ml)', value: 50 },
        { label: '1 xícara (100ml)', value: 100 },
        { label: '1 copo (150ml)', value: 150 },
        { label: '1 caneca (250ml)', value: 250 },
      ];
    }
    return [
      { label: '½ copo (100ml)', value: 100 },
      { label: '1 copo (200ml)', value: 200 },
      { label: '1 caneca (300ml)', value: 300 },
      { label: '1 garrafinha (500ml)', value: 500 },
    ];
  }

  if (unit === 'un') {
    if (n.includes('pao')) {
      return [
        { label: '½ pão', value: 0.5 },
        { label: '1 pão', value: 1 },
        { label: '2 pães', value: 2 },
      ];
    }
    return [
      { label: '1 un.', value: 1 },
      { label: '2 un.', value: 2 },
      { label: '3 un.', value: 3 },
    ];
  }

  if (n.includes('manteiga') || n.includes('margarina') || n.includes('requeijao')) {
    return [
      { label: '1 ponta faca (5g)', value: 5 },
      { label: '1 col. chá (10g)', value: 10 },
      { label: '1 col. sopa (20g)', value: 20 },
    ];
  }

  if (n.includes('feijao') || n.includes('sopa') || n.includes('canja') || n.includes('caldo') || n.includes('strogonoff') || n.includes('estrogonofe')) {
    return [
      { label: '1 concha peq. (80g)', value: 80 },
      { label: '1 concha (120g)', value: 120 },
      { label: '1 prato fundo (250g)', value: 250 },
    ];
  }

  if (n.includes('arroz') || n.includes('cuscuz') || n.includes('macarrao') || n.includes('farofa') || n.includes('pure')) {
    return [
      { label: '2 col. sopa (50g)', value: 50 },
      { label: '1 escumadeira (80g)', value: 80 },
      { label: '4 col. sopa (100g)', value: 100 },
      { label: '1 prato rasa (150g)', value: 150 },
    ];
  }

  if (n.includes('aveia') || n.includes('farinha')) {
    return [
      { label: '1 col. sopa (15g)', value: 15 },
      { label: '2 col. sopa (30g)', value: 30 },
      { label: '3 col. sopa (45g)', value: 45 },
    ];
  }

  if (n.includes('frango') || n.includes('carne') || n.includes('bisteca') || n.includes('bife') || n.includes('sardinha') || n.includes('peixe') || n.includes('atum')) {
    if (n.includes('torta') || n.includes('empada') || n.includes('lasanha') || n.includes('panqueca') || n.includes('escondidinho')) {
      return [
        { label: '1 fatia peq. (80g)', value: 80 },
        { label: '1 pedaço médio (120g)', value: 120 },
        { label: '1 porção grande (180g)', value: 180 },
      ];
    }
    return [
      { label: '2 col. sopa (60g)', value: 60 },
      { label: '1 bife/filé peq. (100g)', value: 100 },
      { label: '1 filé médio (150g)', value: 150 },
    ];
  }

  if (n.includes('bolo') || n.includes('torta') || n.includes('pudim') || n.includes('queijo') || n.includes('pizza')) {
    return [
      { label: '1 fatia fina (30g)', value: 30 },
      { label: '1 fatia média (60g)', value: 60 },
      { label: '1 pedaço grande (120g)', value: 120 },
    ];
  }

  if (n.includes('salada') || n.includes('alface') || n.includes('legumes')) {
    return [
      { label: '1 pegador (50g)', value: 50 },
      { label: '1 prato sobremesa (100g)', value: 100 },
      { label: '1 tigela (150g)', value: 150 },
    ];
  }

  return [
    { label: '1 col. sopa (25g)', value: 25 },
    { label: '1 porção peq. (80g)', value: 80 },
    { label: '1 porção média (120g)', value: 120 },
    { label: '1 prato (180g)', value: 180 },
  ];
}

export function getDeduplicatedPortionChips(item: FoodCatalogItem): HouseholdMeasure[] {
  const household = getHouseholdMeasures(item.name, item.unit);
  const seenValues = new Set<number>(household.map((m) => Number(m.value)));
  const extras: HouseholdMeasure[] = [];

  for (const val of item.quick || []) {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0 || seenValues.has(num)) continue;
    seenValues.add(num);
    extras.push({
      label: item.unit === 'un' ? `${num} un.` : `${num}${item.unit}`,
      value: num,
    });
  }

  return [...household, ...extras]
    .sort((a, b) => a.value - b.value)
    .slice(0, 6);
}

export function getDefaultMealByLocalHour(date: Date = new Date()): MealCategory {
  const hour = date.getHours();
  if (hour >= 11 && hour < 15) return 'Almoço';
  if (hour >= 15 && hour < 18) return 'Lanches';
  if (hour >= 18 && hour < 22) return 'Jantar';
  if (hour >= 22) return 'Lanches';
  return 'Café da Manhã';
}

export function getFoodCatalogCategory(
  item: FoodCatalogItem,
): Exclude<FoodCategoryFilter, 'todos' | 'salvos'> {
  const n = normalizeSearchText(item.name);

  if (
    item.unit === 'ml' ||
    n.includes('leite') ||
    n.includes('cafe') ||
    n.includes('suco') ||
    n.includes('vitamina') ||
    n.includes('cha') ||
    n.includes('agua') ||
    n.includes('iogurte') ||
    n.includes('achocolatado') ||
    n.includes('refrigerante') ||
    n.includes('queijo') ||
    n.includes('requeijao') ||
    n.includes('manteiga') ||
    n.includes('margarina')
  ) {
    return 'bebidas';
  }

  if (
    n.includes('frango') ||
    n.includes('carne') ||
    n.includes('bife') ||
    n.includes('bisteca') ||
    n.includes('porco') ||
    n.includes('peixe') ||
    n.includes('sardinha') ||
    n.includes('atum') ||
    n.includes('tilapia') ||
    n.includes('ovo') ||
    n.includes('omelete') ||
    n.includes('linguica') ||
    n.includes('mortadela') ||
    n.includes('presunto') ||
    n.includes('strogonoff') ||
    n.includes('estrogonofe')
  ) {
    return 'carnes_ovos';
  }

  if (
    n.includes('banana') ||
    n.includes('maca') ||
    n.includes('laranja') ||
    n.includes('mamao') ||
    n.includes('melancia') ||
    n.includes('abacaxi') ||
    n.includes('uva') ||
    n.includes('manga') ||
    n.includes('legume') ||
    n.includes('salada') ||
    n.includes('alface') ||
    n.includes('tomate') ||
    n.includes('cenoura') ||
    n.includes('abobora') ||
    n.includes('chuchu') ||
    n.includes('batata') ||
    n.includes('mandioca') ||
    n.includes('aipim') ||
    n.includes('macaxeira') ||
    n.includes('verdura') ||
    n.includes('brocolis')
  ) {
    return 'frutas_verduras';
  }

  return 'paes_graos';
}

export interface MonthlyProgressSummary {
  monthKey: string;
  monthLabel: string;
  totalDaysInMonth: number;
  activeDays: number;
  foodLoggedDays: number;
  waterLoggedDays: number;
  avgCalories: number;
  avgProtein: number;
  avgCarbs: number;
  avgFat: number;
  avgWater: number;
  caloriesHitDays: number;
  proteinHitDays: number;
  waterHitDays: number;
  perfectDays: number;
  supplementCompleteDays: number;
  weightCount: number;
  startWeight: number | null;
  endWeight: number | null;
  weightDelta: number | null;
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function formatMonthLabelPT(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES_PT[m - 1]} ${y}`;
}

export function getOffsetMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || new Date().getMonth() + 1;
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function computeMonthlySummary(
  monthKey: string,
  days: Record<string, DayData>,
  weightLogs: WeightLog[],
  profile: UserProfile,
  supplements: SupplementItem[],
): MonthlyProgressSummary {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || new Date().getMonth() + 1;
  const totalDaysInMonth = new Date(year, month, 0).getDate();
  const targets = calculateNutritionTargets(profile);

  let activeDays = 0;
  let foodLoggedDays = 0;
  let waterLoggedDays = 0;
  let kcalSum = 0;
  let protSum = 0;
  let carbSum = 0;
  let fatSum = 0;
  let waterSum = 0;

  let caloriesHitDays = 0;
  let proteinHitDays = 0;
  let waterHitDays = 0;
  let perfectDays = 0;
  let supplementCompleteDays = 0;

  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  const activeDoseIds = new Set(
    expandSupplementChecklist(supplements).map((entry) => entry.doseId),
  );

  for (const [iso, day] of Object.entries(days)) {
    if (!iso.startsWith(prefix) || !day) continue;
    const foods = Array.isArray(day.foods) ? day.foods : [];
    const water = Math.max(0, Number(day.water) || 0);
    const taken = Array.isArray(day.takenSupplements)
      ? day.takenSupplements.filter((id) => activeDoseIds.has(id))
      : [];
    const wheyExtras = getDayWheySupplementExtras(day, supplements);
    const hasNutrition = foods.length > 0 || wheyExtras.extraDoses > 0;

    if (hasNutrition || water > 0 || taken.length > 0) {
      activeDays += 1;
    }

    let dayKcal = wheyExtras.calories;
    let dayProt = wheyExtras.protein;
    let dayCarb = 0;
    let dayFat = 0;
    for (const f of foods) {
      dayKcal += Number(f.calories) || 0;
      dayProt += Number(f.protein) || 0;
      dayCarb += Number(f.carbs) || 0;
      dayFat += Number(f.fat) || 0;
    }

    if (hasNutrition) {
      foodLoggedDays += 1;
      kcalSum += dayKcal;
      protSum += dayProt;
      carbSum += dayCarb;
      fatSum += dayFat;
    }

    if (water > 0) {
      waterLoggedDays += 1;
      waterSum += water;
    }

    const calHit =
      dayKcal > 0 &&
      dayKcal >= targets.targetCalories * 0.9 &&
      dayKcal <= targets.targetCalories * 1.1;
    const protHit = targets.proteinGrams > 0 && dayProt >= targets.proteinGrams;
    const waterHit = targets.waterTarget > 0 && water >= targets.waterTarget;

    if (calHit) caloriesHitDays += 1;
    if (protHit) proteinHitDays += 1;
    if (waterHit) waterHitDays += 1;
    if (calHit && protHit && waterHit) perfectDays += 1;

    if (activeDoseIds.size > 0 && taken.length >= activeDoseIds.size) {
      supplementCompleteDays += 1;
    }
  }

  const monthWeights = weightLogs
    .filter((w) => w.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date));

  const startWeight = monthWeights.length > 0 ? monthWeights[0].weight : null;
  const endWeight = monthWeights.length > 0 ? monthWeights[monthWeights.length - 1].weight : null;
  const weightDelta =
    monthWeights.length >= 2 && startWeight !== null && endWeight !== null
      ? Math.round((endWeight - startWeight) * 10) / 10
      : null;

  return {
    monthKey,
    monthLabel: formatMonthLabelPT(monthKey),
    totalDaysInMonth,
    activeDays,
    foodLoggedDays,
    waterLoggedDays,
    avgCalories: foodLoggedDays > 0 ? Math.round(kcalSum / foodLoggedDays) : 0,
    avgProtein: foodLoggedDays > 0 ? Math.round((protSum / foodLoggedDays) * 10) / 10 : 0,
    avgCarbs: foodLoggedDays > 0 ? Math.round((carbSum / foodLoggedDays) * 10) / 10 : 0,
    avgFat: foodLoggedDays > 0 ? Math.round((fatSum / foodLoggedDays) * 10) / 10 : 0,
    avgWater: waterLoggedDays > 0 ? Math.round(waterSum / waterLoggedDays) : 0,
    caloriesHitDays,
    proteinHitDays,
    waterHitDays,
    perfectDays,
    supplementCompleteDays,
    weightCount: monthWeights.length,
    startWeight,
    endWeight,
    weightDelta,
  };
}

export interface ConsistencyAchievement {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  unitLabel: string;
  unlocked: boolean;
  tone: 'emerald' | 'sky' | 'rose' | 'amber';
}

function getLongestConsecutiveStreak(sortedIsoDates: string[]): number {
  if (sortedIsoDates.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sortedIsoDates.length; i++) {
    const expectedNext = getOffsetDateISO(sortedIsoDates[i - 1], 1);
    if (sortedIsoDates[i] === expectedNext) {
      cur += 1;
      if (cur > best) best = cur;
    } else if (sortedIsoDates[i] !== sortedIsoDates[i - 1]) {
      cur = 1;
    }
  }
  return best;
}

export function assertConsistencyAchievementsValid(
  list: ConsistencyAchievement[],
): void {
  for (const item of list) {
    if (!Number.isFinite(item.target) || item.target < 1) {
      throw new Error(`Conquista "${item.id}" com meta inválida: ${item.target}`);
    }
    if (item.current < 0 || item.current > item.target) {
      throw new Error(
        `Conquista "${item.id}" com progresso fora do intervalo [0, ${item.target}]: ${item.current}`,
      );
    }
    const expectedUnlocked = item.current >= item.target;
    if (item.unlocked !== expectedUnlocked) {
      throw new Error(
        `Conquista "${item.id}" com unlocked=${item.unlocked} inconsistente com ${item.current}/${item.target}`,
      );
    }
    const descMatch = /\b(\d+)\s+(?:dia|dias|pesagens)\b/i.exec(item.description);
    if (!descMatch || Number(descMatch[1]) !== item.target) {
      throw new Error(
        `Conquista "${item.id}" (${item.title}) diverge entre meta=${item.target} e descrição="${item.description}"`,
      );
    }
  }
}

export function computeConsistencyAchievements(state: AppState): ConsistencyAchievement[] {
  const targets = calculateNutritionTargets(state.profile);
  const useWorkoutCredit = Boolean(state.profile.workoutCalorieCredit);
  const foodDatesSet = new Set<string>();
  const waterGoalDatesSet = new Set<string>();
  let proteinHitDays = 0;
  let perfectDays = 0;

  for (const [iso, day] of Object.entries(state.days || {})) {
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const foods = Array.isArray(day.foods) ? day.foods : [];
    const workouts = Array.isArray(day.workouts) ? day.workouts : [];
    const water = Math.max(0, Number(day.water) || 0);
    const wheyExtras = getDayWheySupplementExtras(day, state.supplements || []);

    let dayKcal = wheyExtras.calories;
    let dayProt = wheyExtras.protein;
    for (const f of foods) {
      dayKcal += Number(f.calories) || 0;
      dayProt += Number(f.protein) || 0;
    }

    if (foods.length > 0 || wheyExtras.extraDoses > 0) {
      foodDatesSet.add(iso);
    }

    const burnedKcal = useWorkoutCredit
      ? workouts.reduce((sum, w) => sum + Math.max(0, Number(w.caloriesBurned) || 0), 0)
      : 0;
    const effCalTarget = Math.max(1, targets.targetCalories + burnedKcal);

    const calHit =
      dayKcal > 0 &&
      dayKcal >= effCalTarget * 0.9 &&
      dayKcal <= effCalTarget * 1.1;
    const protHit = targets.proteinGrams > 0 && dayProt >= targets.proteinGrams;
    const waterHit = targets.waterTarget > 0 && water >= targets.waterTarget;

    if (waterHit) {
      waterGoalDatesSet.add(iso);
    }
    if (protHit) {
      proteinHitDays += 1;
    }
    if (calHit && protHit && waterHit) {
      perfectDays += 1;
    }
  }

  const foodDates = Array.from(foodDatesSet).sort();
  const waterGoalDates = Array.from(waterGoalDatesSet).sort();

  const bestWaterStreak = getLongestConsecutiveStreak(waterGoalDates);
  const bestFoodStreak = getLongestConsecutiveStreak(foodDates);
  const weightCount = (state.weightLogs || []).filter(
    (w) => Number.isFinite(Number(w?.weight)) && Number(w.weight) > 0,
  ).length;

  interface AchievementDefinition {
    id: string;
    title: string;
    description: string;
    target: number;
    unitLabel: string;
    tone: ConsistencyAchievement['tone'];
    rawProgress: number;
  }

  const definitions: AchievementDefinition[] = [
    {
      id: 'first_day',
      title: 'Primeiro Registro',
      description: 'Registre suas refeições em pelo menos 1 dia.',
      target: 1,
      unitLabel: 'dia',
      tone: 'emerald',
      rawProgress: foodDates.length,
    },
    {
      id: 'water_first',
      title: 'Meta de Água Batida',
      description: 'Bata 100% da meta diária de água em 1 dia.',
      target: 1,
      unitLabel: 'dia',
      tone: 'sky',
      rawProgress: waterGoalDates.length,
    },
    {
      id: 'water_streak_5',
      title: '5 Dias de Água',
      description: 'Bata 100% da hidratação por 5 dias seguidos.',
      target: 5,
      unitLabel: 'dias',
      tone: 'sky',
      rawProgress: bestWaterStreak,
    },
    {
      id: 'protein_3',
      title: 'Proteína em Dia',
      description: 'Atinja a meta diária de proteína em 3 dias.',
      target: 3,
      unitLabel: 'dias',
      tone: 'rose',
      rawProgress: proteinHitDays,
    },
    {
      id: 'food_streak_7',
      title: 'Semana de Foco',
      description: 'Registre refeições por 7 dias seguidos sem falhar.',
      target: 7,
      unitLabel: 'dias',
      tone: 'emerald',
      rawProgress: bestFoodStreak,
    },
    {
      id: 'days_14',
      title: 'Rotina Forte',
      description: 'Mantenha refeições registradas por 14 dias seguidos.',
      target: 14,
      unitLabel: 'dias',
      tone: 'emerald',
      rawProgress: bestFoodStreak,
    },
    {
      id: 'weigh_3',
      title: 'Acompanhando o Peso',
      description: 'Registre pelo menos 3 pesagens na aba Evolução.',
      target: 3,
      unitLabel: 'pesagens',
      tone: 'amber',
      rawProgress: weightCount,
    },
    {
      id: 'perfect_day',
      title: 'Dia Perfeito',
      description: 'Bata calorias, proteína e água em 1 dia completo.',
      target: 1,
      unitLabel: 'dia',
      tone: 'amber',
      rawProgress: perfectDays,
    },
  ];

  const entries: ConsistencyAchievement[] = definitions.map((def) => {
    const safeCurrent = Math.max(0, Math.min(def.target, Math.floor(def.rawProgress)));
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      current: safeCurrent,
      target: def.target,
      unitLabel: def.unitLabel,
      unlocked: safeCurrent >= def.target,
      tone: def.tone,
    };
  });

  const isDev = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDev) {
    assertConsistencyAchievementsValid(entries);
  }

  return entries;
}

export interface ActiveStreaksSummary {
  mealCurrentStreak: number;
  mealBestStreak: number;
  mealTodayLogged: boolean;
  waterCurrentStreak: number;
  waterTodayHit: boolean;
  totalFoodDays: number;
}

export function computeActiveStreaks(
  days: Record<string, DayData>,
  waterTarget: number,
  referenceTodayISO: string = getTodayISO(),
  supplements: SupplementItem[] = [],
): ActiveStreaksSummary {
  const foodDateSet = new Set<string>();
  const waterHitSet = new Set<string>();

  for (const [iso, day] of Object.entries(days)) {
    if (!day || iso > referenceTodayISO) continue;
    const wheyExtras = getDayWheySupplementExtras(day, supplements);
    if ((Array.isArray(day.foods) && day.foods.length > 0) || wheyExtras.extraDoses > 0) {
      foodDateSet.add(iso);
    }
    if (waterTarget > 0 && (Number(day.water) || 0) >= waterTarget) {
      waterHitSet.add(iso);
    }
  }

  const countBackFrom = (dateSet: Set<string>, startIso: string): number => {
    let count = 0;
    let cursor = startIso;
    while (dateSet.has(cursor)) {
      count += 1;
      cursor = getOffsetDateISO(cursor, -1);
    }
    return count;
  };

  const yesterdayISO = getOffsetDateISO(referenceTodayISO, -1);
  const mealTodayLogged = foodDateSet.has(referenceTodayISO);
  const mealCurrentStreak = mealTodayLogged
    ? countBackFrom(foodDateSet, referenceTodayISO)
    : countBackFrom(foodDateSet, yesterdayISO);

  const waterTodayHit = waterHitSet.has(referenceTodayISO);
  const waterCurrentStreak = waterTodayHit
    ? countBackFrom(waterHitSet, referenceTodayISO)
    : countBackFrom(waterHitSet, yesterdayISO);

  const sortedFoodDates = Array.from(foodDateSet).sort();
  const mealBestStreak = Math.max(mealCurrentStreak, getLongestConsecutiveStreak(sortedFoodDates));

  return {
    mealCurrentStreak,
    mealBestStreak,
    mealTodayLogged,
    waterCurrentStreak,
    waterTodayHit,
    totalFoodDays: foodDateSet.size,
  };
}

export interface RemainingAfterSuggestion {
  kcal: number;
  protein: number;
  covered: boolean;
}

export interface SmartFoodSuggestion {
  id: string;
  name: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  reasonTag: string;
  remainingAfter: RemainingAfterSuggestion;
}

export interface SmartComboSuggestion {
  id: string;
  title: string;
  subtitle: string;
  items: SmartFoodSuggestion[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  remainingAfter: RemainingAfterSuggestion;
}

export interface AdjustedMacroRemaining {
  remKcal: number;
  remProt: number;
  remCarb: number;
  remFat: number;
  deductedDoses: number;
  deductedKcal: number;
  deductedProt: number;
  wheyDeductionNotice: string | null;
}

export const MAX_SUGGESTION_GRAMS_HARD_CAP = 400;
export const MAX_SUGGESTION_EGGS = 4;

function formatMacroValuePtBR(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString('pt-BR')
    : rounded.toFixed(1).replace('.', ',');
}

function computeRemainingAfterTotals(
  budgetKcal: number,
  needProt: number,
  addedKcal: number,
  addedProt: number,
): RemainingAfterSuggestion {
  const remKcal = Math.max(0, Math.round(budgetKcal - addedKcal));
  const remProt = Math.max(0, Math.round((needProt - addedProt) * 10) / 10);
  return {
    kcal: remKcal,
    protein: remProt,
    covered: remKcal <= 80 && remProt < 5,
  };
}

export function computeAdjustedMacroRemaining(params: {
  remKcal: number;
  remProt: number;
  remCarb: number;
  remFat?: number;
  pendingWhey?: Partial<PendingWheySummary>;
}): AdjustedMacroRemaining {
  const rawKcal = Math.round(Number(params.remKcal) || 0);
  const rawProt = Math.round((Number(params.remProt) || 0) * 10) / 10;
  const rawCarb = Math.round((Number(params.remCarb) || 0) * 10) / 10;
  const rawFat = Math.round((Number(params.remFat) || 0) * 10) / 10;

  const cappedDoses = Math.min(2, Math.max(0, Math.floor(Number(params.pendingWhey?.dosesCount) || 0)));
  const hasRemainingNeed = rawKcal > 0 || rawProt > 0;
  const deductedDoses = hasRemainingNeed ? cappedDoses : 0;
  const rawPendingKcal = Number(params.pendingWhey?.calories);
  const rawPendingProt = Number(params.pendingWhey?.proteinG);

  const deductedKcal =
    deductedDoses > 0
      ? Math.min(
          deductedDoses * WHEY_DOSE_CALORIES,
          Math.max(
            0,
            Math.round(
              Number.isFinite(rawPendingKcal) && rawPendingKcal > 0
                ? rawPendingKcal
                : deductedDoses * WHEY_DOSE_CALORIES,
            ),
          ),
        )
      : 0;

  const deductedProt =
    deductedDoses > 0
      ? Math.min(
          deductedDoses * WHEY_DOSE_PROTEIN_G,
          Math.max(
            0,
            Math.round(
              (Number.isFinite(rawPendingProt) && rawPendingProt > 0
                ? rawPendingProt
                : deductedDoses * WHEY_DOSE_PROTEIN_G) * 10,
            ) / 10,
          ),
        )
      : 0;

  const remKcal = rawKcal > 0 ? Math.max(0, Math.round(rawKcal - deductedKcal)) : rawKcal;
  const remProt =
    rawProt > 0 ? Math.max(0, Math.round((rawProt - deductedProt) * 10) / 10) : rawProt;

  const wheyDeductionNotice =
    deductedDoses > 0
      ? `Descontando ${
          deductedDoses === 1 ? '1 dose de whey pendente' : `${deductedDoses} doses de whey pendentes`
        } (−${deductedKcal} kcal · −${formatMacroValuePtBR(deductedProt)} g de proteína)`
      : null;

  return {
    remKcal,
    remProt,
    remCarb: rawCarb,
    remFat: rawFat,
    deductedDoses,
    deductedKcal,
    deductedProt,
    wheyDeductionNotice,
  };
}

function buildSmartFoodEntry(
  item: FoodCatalogItem,
  quantity: number,
  reasonTag: string,
  budgetKcal = 0,
  needProt = 0,
): SmartFoodSuggestion {
  const factor = item.unit === 'un' ? quantity : quantity / 100;
  const calories = Math.round(item.calPer100 * factor);
  const protein = Math.round(item.protPer100 * factor * 10) / 10;
  return {
    id: item.id,
    name: item.name,
    quantity,
    unit: item.unit,
    calories,
    protein,
    carbs: Math.round(item.carbPer100 * factor * 10) / 10,
    fat: Math.round(item.fatPer100 * factor * 10) / 10,
    reasonTag,
    remainingAfter: computeRemainingAfterTotals(budgetKcal, needProt, calories, protein),
  };
}

export function clampSuggestionQty(
  item: FoodCatalogItem,
  rawQty: number,
  pendingWheyDoses = 0,
): number {
  const safeRaw = Number.isFinite(rawQty) ? rawQty : item.unit === 'un' ? 1 : 100;
  const cappedWheyDoses = Math.min(2, Math.max(0, Math.floor(pendingWheyDoses)));

  if (isWheySupplementName(item.name)) {
    if (cappedWheyDoses <= 0) return 0;
    if (item.unit === 'un') {
      return Math.max(1, Math.min(cappedWheyDoses, Math.round(safeRaw)));
    }
    if (item.unit === 'ml') {
      const maxMl = cappedWheyDoses * WHEY_DOSE_WATER_ML;
      return Math.max(150, Math.min(maxMl, Math.round(safeRaw / 50) * 50));
    }
    const maxGrams = cappedWheyDoses * 30;
    return Math.max(30, Math.min(maxGrams, Math.round(safeRaw / 30) * 30));
  }

  if (item.unit === 'un') {
    const isEgg = normalizeSearchText(item.name).includes('ovo');
    const maxUnits = isEgg ? MAX_SUGGESTION_EGGS : 3;
    return Math.max(1, Math.min(maxUnits, Math.round(safeRaw)));
  }

  if (item.unit === 'ml') {
    const step = 50;
    return Math.max(100, Math.min(350, Math.round(safeRaw / step) * step));
  }

  const step = 10;
  if (item.calPer100 >= 450) {
    return Math.max(10, Math.min(40, Math.round(safeRaw / step) * step));
  }
  if (item.calPer100 >= 300) {
    return Math.max(20, Math.min(100, Math.round(safeRaw / step) * step));
  }
  const preferredMax = 250;
  return Math.max(50, Math.min(MAX_SUGGESTION_GRAMS_HARD_CAP, Math.min(preferredMax, Math.round(safeRaw / step) * step)));
}

export function computeSimpleRemainingFoodSuggestions(params: {
  remKcal: number;
  remProt: number;
  remCarb: number;
  remFat?: number;
  pendingWhey?: Partial<PendingWheySummary>;
  catalog?: FoodCatalogItem[];
}): string[] {
  const plan = computeMacroCompletionSuggestions(
    params.remKcal,
    params.remProt,
    params.remCarb,
    params.remFat ?? 0,
    params.catalog ?? FOOD_CATALOG,
    params.pendingWhey,
  );
  const { adjusted, honestRemainingNote } = plan;
  const protRem = Math.round(adjusted.remProt * 10) / 10;
  const carbRem = Math.round(adjusted.remCarb * 10) / 10;
  const calDiff = Math.round(adjusted.remKcal);
  const suggestions: string[] = [];

  if (protRem >= 6) {
    const mealProtTarget = Math.min(protRem, 42);
    const chickenG = Math.min(
      200,
      Math.max(50, Math.round(((mealProtTarget / 32) * 100) / 10) * 10),
    );
    const eggs = Math.min(
      MAX_SUGGESTION_EGGS,
      Math.max(1, Math.round(mealProtTarget / 6.3)),
    );
    const soyG = Math.min(60, Math.max(20, Math.round(((mealProtTarget / 50) * 100) / 10) * 10));
    const protLabel = `${formatMacroValuePtBR(protRem)} g`;

    if (protRem >= 24) {
      suggestions.push(
        `Proteína (faltam ${protLabel}${adjusted.deductedDoses > 0 ? ' após whey' : ''} — porção por refeição): ${chickenG}g de frango, 1 lata de sardinha (125g), ${soyG}g de proteína de soja ou ${eggs} ovos`,
      );
    } else if (protRem >= 12) {
      suggestions.push(
        `Proteína (${protLabel}${adjusted.deductedDoses > 0 ? ' após whey' : ''}): ${chickenG}g de frango, ${eggs} ${eggs === 1 ? 'ovo' : 'ovos'} + 250 ml de leite ou 1 lata de sardinha`,
      );
    } else {
      suggestions.push(
        `Proteína (${protLabel}${adjusted.deductedDoses > 0 ? ' após whey' : ''}): ${eggs} ${eggs === 1 ? 'ovo' : 'ovos'}, 250 ml de leite ou ${chickenG}g de frango`,
      );
    }
  }

  if (carbRem >= 15 && calDiff > 60) {
    const mealCarbTarget = Math.min(carbRem, 55);
    const riceG = Math.min(
      200,
      Math.max(50, Math.round(((mealCarbTarget / 28) * 100) / 10) * 10),
    );
    const riceSpoons = Math.min(8, Math.max(2, Math.round(riceG / 25)));
    const bananas = Math.min(2, Math.max(1, Math.round(mealCarbTarget / 17)));
    const carbLabel = `${formatMacroValuePtBR(carbRem)} g`;

    if (carbRem > 45) {
      suggestions.push(
        `Carbo (faltam ${carbLabel} — porção prática): ${riceSpoons} col. sopa de arroz (${riceG}g), 1 pão francês ou ${bananas} ${bananas === 1 ? 'banana' : 'bananas'}`,
      );
    } else {
      suggestions.push(
        `Carbo (${carbLabel}): ${riceSpoons} col. sopa de arroz (${riceG}g) ou ${bananas} ${bananas === 1 ? 'banana' : 'bananas'}`,
      );
    }
  }

  if (suggestions.length === 0 && calDiff >= 120) {
    suggestions.push(
      calDiff <= 220
        ? `Ainda cabem ${calDiff.toLocaleString('pt-BR')} kcal: 1 pão francês com ovo ou 1 banana com 200 ml de leite`
        : `Ainda cabem ${calDiff.toLocaleString('pt-BR')} kcal: 1 pão com 2 ovos (~280 kcal) ou 1 banana com aveia e leite`,
    );
  }

  if (suggestions.length === 0 && calDiff < -120) {
    suggestions.push(
      `Você passou ${Math.abs(calDiff).toLocaleString('pt-BR')} kcal da meta; priorize água e saladas leves até o fim do dia.`,
    );
    return suggestions;
  }

  if (suggestions.length > 0 && adjusted.wheyDeductionNotice) {
    suggestions.unshift(adjusted.wheyDeductionNotice);
  }

  if (suggestions.length > 0 && honestRemainingNote) {
    suggestions.push(honestRemainingNote);
  }

  return suggestions;
}

export function computeMacroCompletionSuggestions(
  remKcal: number,
  remProt: number,
  remCarb: number,
  remFat: number,
  catalog: FoodCatalogItem[],
  pendingWhey?: Partial<PendingWheySummary>,
): {
  adjusted: AdjustedMacroRemaining;
  combos: SmartComboSuggestion[];
  singles: SmartFoodSuggestion[];
  headline: string;
  honestRemainingNote: string | null;
} {
  const safeCatalog = catalog.length > 0 ? catalog : FOOD_CATALOG;
  const adjusted = computeAdjustedMacroRemaining({
    remKcal,
    remProt,
    remCarb,
    remFat,
    pendingWhey,
  });

  const budgetKcal = Math.max(0, Math.round(adjusted.remKcal));
  const needProt = Math.max(0, Math.round(adjusted.remProt * 10) / 10);
  const needCarb = Math.max(0, Math.round(adjusted.remCarb * 10) / 10);
  const needFat = Math.max(0, Math.round(adjusted.remFat * 10) / 10);

  if (budgetKcal <= 60 && needProt < 8) {
    const lightSalada = safeCatalog.find((f) => f.id === 'alface_tomate') || safeCatalog[0];
    return {
      adjusted,
      headline:
        adjusted.remKcal < -80
          ? `Você já passou ${Math.abs(Math.round(adjusted.remKcal)).toLocaleString('pt-BR')} kcal hoje. Se sentir fome, priorize opções bem leves:`
          : adjusted.deductedDoses > 0
            ? 'Com o whey pendente de hoje, sua meta já fica praticamente fechada!'
            : 'Sua meta do dia está praticamente fechada!',
      combos: [],
      singles: [buildSmartFoodEntry(lightSalada, 120, 'Leve e saciante', budgetKcal, needProt)],
      honestRemainingNote: null,
    };
  }

  const isLargeRemaining = budgetKcal > 600 || needProt > 45;
  let headline = `Faltam ${budgetKcal.toLocaleString('pt-BR')} kcal`;
  if (needProt >= 12 && needCarb >= 20) {
    headline += ` · ${formatMacroValuePtBR(needProt)} g de proteína · ${formatMacroValuePtBR(needCarb)} g de carbo`;
  } else if (needProt >= 10) {
    headline += ` · ${formatMacroValuePtBR(needProt)} g de proteína`;
  } else if (needCarb >= 18) {
    headline += ` · ${formatMacroValuePtBR(needCarb)} g de carboidrato`;
  }
  if (isLargeRemaining) {
    headline += ' (porções realistas para uma refeição)';
  }

  const scored = safeCatalog
    .filter((item) => item.calPer100 > 10)
    .filter((item) => !(isWheySupplementName(item.name) && adjusted.deductedDoses <= 0))
    .map((item) => {
      const unitScale = item.unit === 'un' ? 1 : 100;
      const kcalPerStep = item.calPer100 || 1;
      const protDensity = item.protPer100 / kcalPerStep;
      const carbDensity = item.carbPer100 / kcalPerStep;
      const fatDensity = item.fatPer100 / kcalPerStep;

      let idealQty = item.unit === 'un' ? 1 : 100;
      let reasonTag = 'Equilibrado';
      let score = 0;

      if (needProt >= 15 && item.protPer100 / unitScale >= (item.unit === 'un' ? 5 : 15)) {
        const targetByProt = (needProt / Math.max(1, item.protPer100)) * unitScale;
        const maxByKcal = ((budgetKcal * 0.85) / kcalPerStep) * unitScale;
        idealQty = clampSuggestionQty(
          item,
          Math.min(targetByProt, maxByKcal),
          adjusted.deductedDoses,
        );
        reasonTag = 'Alto em proteína';
        score = protDensity * 100 + 25;
      } else if (needCarb >= 20 && item.carbPer100 >= 14) {
        const targetByCarb = (needCarb / Math.max(1, item.carbPer100)) * unitScale;
        const maxByKcal = ((budgetKcal * 0.75) / kcalPerStep) * unitScale;
        idealQty = clampSuggestionQty(
          item,
          Math.min(targetByCarb, maxByKcal),
          adjusted.deductedDoses,
        );
        reasonTag = 'Fonte de energia';
        score = carbDensity * 80 + 15;
      } else {
        const maxByKcal = ((budgetKcal * 0.65) / kcalPerStep) * unitScale;
        idealQty = clampSuggestionQty(item, maxByKcal, adjusted.deductedDoses);
        reasonTag = item.protPer100 >= 6 ? 'Bom equilíbrio' : 'Lanche prático';
        score = protDensity * 45 + carbDensity * 35 + (needFat > 8 ? fatDensity * 20 : 0);
      }

      if (idealQty <= 0) return null;

      const entry = buildSmartFoodEntry(item, idealQty, reasonTag, budgetKcal, needProt);
      const fitPenalty = entry.calories > budgetKcal + 80 ? (entry.calories - budgetKcal) * 0.25 : 0;
      return {
        entry,
        score: score - fitPenalty + (entry.calories > 30 ? 5 : -20),
      };
    })
    .filter((s): s is { entry: SmartFoodSuggestion; score: number } => Boolean(s))
    .filter((s) => s.entry.calories >= 25 && s.entry.calories <= budgetKcal + 120)
    .sort((a, b) => b.score - a.score);

  const singles = scored.slice(0, 6).map((s) => s.entry);

  const byId = (id: string) => safeCatalog.find((f) => f.id === id);
  const combos: SmartComboSuggestion[] = [];

  const chicken = byId('frango_peito_grelhado');
  const rice = byId('arroz_branco');
  const beans = byId('feijao_carioca');
  const egg = byId('ovo_cozido_un') || byId('ovo_frito_un');
  const bread = byId('pao_frances_un');
  const banana = byId('banana_prata_un');
  const oats = byId('aveia_flocos');
  const milk = byId('leite_integral_ml');

  const summarizeCombo = (
    id: string,
    title: string,
    subtitle: string,
    items: SmartFoodSuggestion[],
  ): SmartComboSuggestion => {
    const totalCalories = Math.round(items.reduce((acc, i) => acc + i.calories, 0));
    const totalProtein = Math.round(items.reduce((acc, i) => acc + i.protein, 0) * 10) / 10;
    return {
      id,
      title,
      subtitle,
      items,
      totalCalories,
      totalProtein,
      totalCarbs: Math.round(items.reduce((acc, i) => acc + i.carbs, 0) * 10) / 10,
      totalFat: Math.round(items.reduce((acc, i) => acc + i.fat, 0) * 10) / 10,
      remainingAfter: computeRemainingAfterTotals(
        budgetKcal,
        needProt,
        totalCalories,
        totalProtein,
      ),
    };
  };

  if (budgetKcal >= 320 && chicken && rice && beans) {
    const chickenQty = needProt >= 30 ? 150 : 100;
    const riceQty = needCarb >= 45 ? 180 : needCarb >= 30 ? 150 : 100;
    const combo1 = summarizeCombo(
      'combo_prato_br',
      'Prato Caseiro Equilibrado',
      'Porção realista para ajudar na proteína e energia desta refeição',
      [
        buildSmartFoodEntry(chicken, chickenQty, 'Proteína magra', budgetKcal, needProt),
        buildSmartFoodEntry(rice, riceQty, 'Carbo base', budgetKcal, needProt),
        buildSmartFoodEntry(beans, 100, 'Fibras + ferro', budgetKcal, needProt),
      ],
    );
    if (combo1.totalCalories <= budgetKcal + 120) {
      combos.push(combo1);
    }
  }

  if (budgetKcal >= 200 && bread && egg) {
    const eggQty = needProt >= 35 ? 3 : needProt >= 15 ? 2 : 1;
    const combo2 = summarizeCombo(
      'combo_pao_ovo',
      'Lanche / Café Proteico',
      'Simples, acessível e com boa proteína',
      [
        buildSmartFoodEntry(bread, 1, 'Carbo prático', budgetKcal, needProt),
        buildSmartFoodEntry(egg, eggQty, 'Proteína completa', budgetKcal, needProt),
      ],
    );
    if (combo2.totalCalories <= budgetKcal + 90) {
      combos.push(combo2);
    }
  }

  if (combos.length < 2 && budgetKcal >= 180 && banana && oats && milk) {
    const combo3 = summarizeCombo(
      'combo_banana_aveia',
      'Banana com Aveia & Leite',
      'Lanche prático com fibras e saciedade',
      [
        buildSmartFoodEntry(banana, 1, 'Fruta', budgetKcal, needProt),
        buildSmartFoodEntry(oats, 30, 'Fibras', budgetKcal, needProt),
        buildSmartFoodEntry(milk, 200, 'Cálcio + proteína', budgetKcal, needProt),
      ],
    );
    if (combo3.totalCalories <= budgetKcal + 90) {
      combos.push(combo3);
    }
  }

  const referenceRemaining = combos[0]?.remainingAfter ?? singles[0]?.remainingAfter ?? null;
  let honestRemainingNote: string | null = null;
  if (
    referenceRemaining &&
    !referenceRemaining.covered &&
    (referenceRemaining.kcal > 80 || referenceRemaining.protein >= 5)
  ) {
    const remParts: string[] = [];
    if (referenceRemaining.kcal > 50) {
      remParts.push(`${referenceRemaining.kcal.toLocaleString('pt-BR')} kcal`);
    }
    if (referenceRemaining.protein >= 3) {
      remParts.push(`${formatMacroValuePtBR(referenceRemaining.protein)} g de proteína`);
    }
    if (remParts.length > 0) {
      honestRemainingNote = `Depois destas opções ainda faltariam cerca de ${remParts.join(' e ')} — sem pressa, dá para completar nas próximas refeições.`;
    }
  }

  return { adjusted, combos, singles, headline, honestRemainingNote };
}

export function categorizeShoppingName(rawName: string): ShoppingCategory {
  const n = normalizeSearchText(rawName);
  if (
    n.includes('frango') ||
    n.includes('carne') ||
    n.includes('bife') ||
    n.includes('patinho') ||
    n.includes('ovo') ||
    n.includes('peixe') ||
    n.includes('tilapia') ||
    n.includes('sardinha') ||
    n.includes('atum') ||
    n.includes('bisteca') ||
    n.includes('porco') ||
    n.includes('whey')
  ) {
    return 'proteinas';
  }
  if (
    n.includes('leite') ||
    n.includes('iogurte') ||
    n.includes('queijo') ||
    n.includes('requeijao') ||
    n.includes('manteiga') ||
    n.includes('margarina')
  ) {
    return 'laticinios';
  }
  if (
    n.includes('banana') ||
    n.includes('maca') ||
    n.includes('laranja') ||
    n.includes('mamao') ||
    n.includes('melancia') ||
    n.includes('abacaxi') ||
    n.includes('alface') ||
    n.includes('tomate') ||
    n.includes('legume') ||
    n.includes('salada') ||
    n.includes('verdura') ||
    n.includes('cenoura') ||
    n.includes('brocolis') ||
    n.includes('abobora')
  ) {
    return 'frutas_legumes';
  }
  if (
    n.includes('arroz') ||
    n.includes('feijao') ||
    n.includes('pao') ||
    n.includes('aveia') ||
    n.includes('tapioca') ||
    n.includes('cuscuz') ||
    n.includes('macarrao') ||
    n.includes('batata') ||
    n.includes('mandioca') ||
    n.includes('farinha')
  ) {
    return 'carbos';
  }
  return 'outros';
}

function cleanShoppingBaseName(name: string): string {
  return name
    .replace(/\((média[^)]*|cozido|grelhado|unidade[^)]*|escorrida)\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

function formatSuggestedWeeklyQuantity(totalQty: number, unit: FoodUnit, scaleDays: number): string {
  const projected = totalQty * scaleDays;
  if (unit === 'un') {
    const count = Math.max(2, Math.round(projected));
    return `~${count} un.`;
  }
  if (unit === 'ml') {
    const ml = Math.max(300, Math.round(projected / 100) * 100);
    return ml >= 1000 ? `~${(ml / 1000).toFixed(1).replace('.0', '')} L` : `~${ml} ml`;
  }
  const grams = Math.max(150, Math.round(projected / 50) * 50);
  return grams >= 1000 ? `~${(grams / 1000).toFixed(1).replace('.0', '')} kg` : `~${grams} g`;
}

export function generateAutoShoppingList(
  days: Record<string, DayData>,
  favoriteMeals: FavoriteMeal[],
  existingList: ShoppingListItem[],
  weeklyPlan: WeeklyPlanItem[] = [],
  preferWeeklyPlan = false,
): ShoppingListItem[] {
  const today = getTodayISO();
  const minIso = getOffsetDateISO(today, -14);

  const tally = new Map<
    string,
    {
      displayName: string;
      totalQty: number;
      unit: FoodUnit;
      hits: number;
    }
  >();

  let foodDaysObserved = 0;

  if (preferWeeklyPlan && weeklyPlan.length > 0) {
    for (const item of weeklyPlan) {
      const cleanName = cleanShoppingBaseName(item.name);
      if (!cleanName) continue;
      const key = `${normalizeSearchText(cleanName)}__${item.unit}`;
      const cur = tally.get(key);
      if (cur) {
        cur.totalQty += Number(item.quantity) || 0;
        cur.hits += 1;
      } else {
        tally.set(key, {
          displayName: cleanName,
          totalQty: Number(item.quantity) || 0,
          unit: item.unit,
          hits: 1,
        });
      }
    }
  } else {
    for (const [iso, day] of Object.entries(days)) {
      if (!day || iso < minIso || iso > today) continue;
      const foods = Array.isArray(day.foods) ? day.foods : [];
      if (foods.length > 0) foodDaysObserved += 1;
      for (const f of foods) {
        const cleanName = cleanShoppingBaseName(f.name);
        if (!cleanName) continue;
        const key = `${normalizeSearchText(cleanName)}__${f.unit}`;
        const cur = tally.get(key);
        if (cur) {
          cur.totalQty += Number(f.quantity) || 0;
          cur.hits += 1;
        } else {
          tally.set(key, {
            displayName: cleanName,
            totalQty: Number(f.quantity) || 0,
            unit: f.unit,
            hits: 1,
          });
        }
      }
    }

    for (const fav of favoriteMeals) {
      for (const item of fav.items || []) {
        const cleanName = cleanShoppingBaseName(item.name);
        if (!cleanName) continue;
        const key = `${normalizeSearchText(cleanName)}__${item.unit}`;
        const cur = tally.get(key);
        if (cur) {
          cur.totalQty += Number(item.quantity) || 0;
          cur.hits += 2;
        } else {
          tally.set(key, {
            displayName: cleanName,
            totalQty: Number(item.quantity) || 0,
            unit: item.unit,
            hits: 2,
          });
        }
      }
    }

    for (const item of weeklyPlan) {
      const cleanName = cleanShoppingBaseName(item.name);
      if (!cleanName) continue;
      const key = `${normalizeSearchText(cleanName)}__${item.unit}`;
      const cur = tally.get(key);
      if (cur) {
        cur.totalQty += Number(item.quantity) || 0;
        cur.hits += 1;
      } else {
        tally.set(key, {
          displayName: cleanName,
          totalQty: Number(item.quantity) || 0,
          unit: item.unit,
          hits: 1,
        });
      }
    }
  }

  // Fallback para usuário iniciante sem histórico ainda
  if (tally.size === 0) {
    const starterStaples: Array<{ name: string; quantityHint: string; category: ShoppingCategory }> = [
      { name: 'Peito de frango', quantityHint: '~1 kg', category: 'proteinas' },
      { name: 'Ovos de galinha', quantityHint: '1 dúzia (12 un.)', category: 'proteinas' },
      { name: 'Arroz branco', quantityHint: '~1 kg', category: 'carbos' },
      { name: 'Feijão carioca', quantityHint: '~1 kg', category: 'carbos' },
      { name: 'Pão francês', quantityHint: '~6 un.', category: 'carbos' },
      { name: 'Banana prata', quantityHint: '~6 un.', category: 'frutas_legumes' },
      { name: 'Salada (alface e tomate)', quantityHint: '~500 g', category: 'frutas_legumes' },
      { name: 'Leite integral ou desnatado', quantityHint: '2 L', category: 'laticinios' },
    ];
    const manualItems = existingList.filter((i) => i.source === 'manual');
    const prevChecked = new Map(existingList.map((i) => [normalizeSearchText(i.name), i.checked]));
    const autoItems: ShoppingListItem[] = starterStaples.map((s, idx) => ({
      id: `shop_auto_${idx}_${normalizeSearchText(s.name).replace(/[^a-z0-9]/g, '_').slice(0, 24)}`,
      name: s.name,
      quantityHint: s.quantityHint,
      category: s.category,
      checked: prevChecked.get(normalizeSearchText(s.name)) ?? false,
      source: 'auto',
    }));
    return [...manualItems, ...autoItems];
  }

  const prevCheckedByName = new Map(
    existingList.map((i) => [normalizeSearchText(i.name), i.checked]),
  );
  const manualItems = existingList.filter((i) => i.source === 'manual');
  const manualNamesSet = new Set(manualItems.map((i) => normalizeSearchText(i.name)));

  const weekMultiplier =
    preferWeeklyPlan && weeklyPlan.length > 0
      ? 1
      : foodDaysObserved > 0
        ? Math.min(7, Math.max(1, 7 / foodDaysObserved))
        : 3;

  const autoEntries = Array.from(tally.values())
    .filter((entry) => !manualNamesSet.has(normalizeSearchText(entry.displayName)))
    .sort((a, b) => b.hits - a.hits || a.displayName.localeCompare(b.displayName))
    .slice(0, 24)
    .map((entry, idx): ShoppingListItem => {
      const slug = normalizeSearchText(entry.displayName)
        .replace(/[^a-z0-9]/g, '_')
        .slice(0, 32);
      return {
        id: `shop_auto_${idx}_${slug || idx}`,
        name: entry.displayName,
        quantityHint: formatSuggestedWeeklyQuantity(entry.totalQty, entry.unit, weekMultiplier),
        category: categorizeShoppingName(entry.displayName),
        checked: prevCheckedByName.get(normalizeSearchText(entry.displayName)) ?? false,
        source: 'auto',
      };
    });

  return [...manualItems, ...autoEntries];
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function compute7DayMovingAverage(logs: WeightLog[]): (number | null)[] {
  if (logs.length === 0) return [];
  return logs.map((entry, idx) => {
    const endDate = new Date(`${entry.date}T12:00:00`).getTime();
    if (!Number.isFinite(endDate)) return Math.round(entry.weight * 10) / 10;
    const startDate = endDate - 6 * 24 * 60 * 60 * 1000;
    const windowWeights: number[] = [];
    for (let j = 0; j <= idx; j++) {
      const t = new Date(`${logs[j].date}T12:00:00`).getTime();
      if (Number.isFinite(t) && t >= startDate && t <= endDate) {
        windowWeights.push(Number(logs[j].weight) || 0);
      }
    }
    if (windowWeights.length === 0) return Math.round(entry.weight * 10) / 10;
    const avg = windowWeights.reduce((acc, w) => acc + w, 0) / windowWeights.length;
    return Math.round(avg * 10) / 10;
  });
}

export type DayCompletenessStatus = 'complete' | 'partial' | 'empty';

export const WEEKLY_COMPLETE_DAY_KCAL_RATIO = 0.5;

export function classifyDayCompleteness(
  dayKcal: number,
  kcalTarget: number,
): DayCompletenessStatus {
  const safeKcal = Math.max(0, Number(dayKcal) || 0);
  if (safeKcal <= 0) return 'empty';
  const safeTarget = Math.max(0, Number(kcalTarget) || 0);
  if (safeTarget <= 0) return 'complete';
  return safeKcal >= safeTarget * WEEKLY_COMPLETE_DAY_KCAL_RATIO ? 'complete' : 'partial';
}

export function formatWeeklyBreakdownText(
  completeDays: number,
  partialDays: number,
  emptyDays: number,
): string {
  const parts: string[] = [];
  const completeUnit = completeDays === 1 ? 'dia completo' : 'dias completos';
  parts.push(
    completeDays > 0
      ? `Média de ${completeDays} ${completeUnit}`
      : `0 ${completeUnit}`,
  );
  if (partialDays > 0) {
    parts.push(
      `${partialDays} ${partialDays === 1 ? 'dia parcial fora da média' : 'dias parciais fora da média'}`,
    );
  }
  if (emptyDays > 0) {
    parts.push(`${emptyDays} sem registro`);
  }
  return parts.join(' · ');
}

export interface WeeklyWindowNutritionMetrics {
  startDateISO: string;
  endDateISO: string;
  completeDaysCount: number;
  partialDaysCount: number;
  emptyDaysCount: number;
  foodDaysCount: number;
  waterDaysCount: number;
  avgCalories: number | null;
  avgProtein: number | null;
  avgWater: number | null;
}

export function computeWeeklyWindowNutritionMetrics(
  days: Record<string, DayData>,
  endDateISO: string = getTodayISO(),
  supplements: SupplementItem[] = [],
  targetCalories: number = 0,
): WeeklyWindowNutritionMetrics {
  const startDateISO = getOffsetDateISO(endDateISO, -6);
  let completeDaysCount = 0;
  let partialDaysCount = 0;
  let emptyDaysCount = 0;
  let foodDaysCount = 0;
  let waterDaysCount = 0;
  let completeKcalSum = 0;
  let completeProtSum = 0;
  let completeWaterSum = 0;

  for (let i = 0; i < 7; i++) {
    const dateISO = getOffsetDateISO(startDateISO, i);
    const day = days[dateISO];
    const foods = Array.isArray(day?.foods) ? day.foods : [];
    const water = Math.max(0, Number(day?.water) || 0);
    const wheyExtras = getDayWheySupplementExtras(day, supplements);

    let dayKcal = wheyExtras.calories;
    let dayProt = wheyExtras.protein;
    for (const f of foods) {
      dayKcal += Number(f.calories) || 0;
      dayProt += Number(f.protein) || 0;
    }

    if (dayKcal > 0 || foods.length > 0 || wheyExtras.extraDoses > 0) {
      foodDaysCount += 1;
    }
    if (water > 0) {
      waterDaysCount += 1;
    }

    const status = classifyDayCompleteness(dayKcal, targetCalories);
    if (status === 'complete') {
      completeDaysCount += 1;
      completeKcalSum += dayKcal;
      completeProtSum += dayProt;
      completeWaterSum += water;
    } else if (status === 'partial') {
      partialDaysCount += 1;
    } else {
      emptyDaysCount += 1;
    }
  }

  return {
    startDateISO,
    endDateISO,
    completeDaysCount,
    partialDaysCount,
    emptyDaysCount,
    foodDaysCount,
    waterDaysCount,
    avgCalories:
      completeDaysCount > 0 ? Math.round(completeKcalSum / completeDaysCount) : null,
    avgProtein:
      completeDaysCount > 0
        ? Math.round((completeProtSum / completeDaysCount) * 10) / 10
        : null,
    avgWater:
      completeDaysCount > 0 ? Math.round(completeWaterSum / completeDaysCount) : null,
  };
}

export interface WeeklySummaryMetrics {
  startDateISO: string;
  endDateISO: string;
  avgWeight: number | null;
  weightLogsCount: number;
  avgProtein: number | null;
  avgCalories: number | null;
  completeDaysCount: number;
  partialDaysCount: number;
  emptyDaysCount: number;
  foodDaysCount: number;
  workoutsCount: number;
  totalWorkoutMin: number;
  totalWorkoutKcal: number;
  avgWater: number | null;
  waterDaysCount: number;
  activeDaysCount: number;
}

export function computeWeeklySummary(
  days: Record<string, DayData>,
  weightLogs: WeightLog[],
  endDateISO: string = getTodayISO(),
  supplements: SupplementItem[] = [],
  targetCalories: number = 0,
): WeeklySummaryMetrics {
  const startDateISO = getOffsetDateISO(endDateISO, -6);

  const periodWeights = weightLogs.filter(
    (log) => log.date >= startDateISO && log.date <= endDateISO,
  );
  const avgWeight =
    periodWeights.length > 0
      ? Math.round(
          (periodWeights.reduce((sum, l) => sum + (Number(l.weight) || 0), 0) /
            periodWeights.length) *
            10,
        ) / 10
      : null;

  const windowMetrics = computeWeeklyWindowNutritionMetrics(
    days,
    endDateISO,
    supplements,
    targetCalories,
  );

  let workoutsCount = 0;
  let totalWorkoutMin = 0;
  let totalWorkoutKcal = 0;
  let activeDaysCount = 0;

  for (let i = 0; i < 7; i++) {
    const dateISO = getOffsetDateISO(startDateISO, i);
    const day = days[dateISO];
    if (!day) continue;

    const foods = Array.isArray(day.foods) ? day.foods : [];
    const workouts = Array.isArray(day.workouts) ? day.workouts : [];
    const water = Math.max(0, Number(day.water) || 0);
    const wheyExtras = getDayWheySupplementExtras(day, supplements);

    const hasFood = foods.length > 0 || wheyExtras.extraDoses > 0;
    const hasWater = water > 0;
    const hasWorkout = workouts.length > 0;

    if (hasFood || hasWater || hasWorkout) {
      activeDaysCount += 1;
    }
    if (hasWorkout) {
      workoutsCount += workouts.length;
      for (const w of workouts) {
        totalWorkoutMin += Number(w.durationMin) || 0;
        totalWorkoutKcal += Number(w.caloriesBurned) || 0;
      }
    }
  }

  return {
    startDateISO,
    endDateISO,
    avgWeight,
    weightLogsCount: periodWeights.length,
    avgProtein: windowMetrics.avgProtein,
    avgCalories: windowMetrics.avgCalories,
    completeDaysCount: windowMetrics.completeDaysCount,
    partialDaysCount: windowMetrics.partialDaysCount,
    emptyDaysCount: windowMetrics.emptyDaysCount,
    foodDaysCount: windowMetrics.foodDaysCount,
    workoutsCount,
    totalWorkoutMin,
    totalWorkoutKcal,
    avgWater: windowMetrics.avgWater,
    waterDaysCount: windowMetrics.waterDaysCount,
    activeDaysCount,
  };
}



