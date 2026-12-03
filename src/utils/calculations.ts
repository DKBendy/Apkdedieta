import { GOAL_CONFIG } from '../data/foods';
import type {
  AppState,
  DayData,
  FoodCatalogItem,
  FoodCategoryFilter,
  NutritionTargets,
  SupplementItem,
  UserProfile,
  WaterPreset,
  WeightLog,
} from '../types/nutriflow';

export const STORAGE_KEY = 'nutriflow_data_v1';

export const DEFAULT_WATER_PRESETS: WaterPreset[] = [
  { ml: 200, label: 'Copo' },
  { ml: 300, label: 'Caneca' },
  { ml: 500, label: 'Garrafa' },
];

export function getTodayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().split('T')[0];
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
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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
    },
    reminder: {
      enabled: false,
      intervalMinutes: 60,
      quietHoursEnabled: true,
      startHour: 7,
      endHour: 22,
    },
    selectedDate: today,
    days: {
      [today]: {
        water: 0,
        foods: [],
        takenSupplements: [],
      },
    },
    weightLogs: [],
    customFoods: [],
    favoriteMeals: [],
    waterPresets: DEFAULT_WATER_PRESETS.map((p) => ({ ...p })),
    supplements: [],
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

  const mergedDays: Record<string, AppState['days'][string]> = {};
  if (parsed.days && typeof parsed.days === 'object') {
    for (const [k, v] of Object.entries(parsed.days)) {
      if (v && typeof v === 'object') {
        mergedDays[k] = {
          water: Math.max(0, Number(v.water) || 0),
          foods: Array.isArray(v.foods) ? v.foods : [],
          takenSupplements: Array.isArray(v.takenSupplements)
            ? v.takenSupplements.filter((id): id is string => typeof id === 'string')
            : [],
        };
      }
    }
  }
  if (!mergedDays[def.selectedDate]) {
    mergedDays[def.selectedDate] = { water: 0, foods: [], takenSupplements: [] };
  }

  const rawTargetWeight = Number(parsed.profile?.targetWeight);
  const targetWeight =
    Number.isFinite(rawTargetWeight) && rawTargetWeight >= 25 && rawTargetWeight <= 350
      ? Math.round(rawTargetWeight * 10) / 10
      : undefined;

  const normalizedSupplements: SupplementItem[] = Array.isArray(parsed.supplements)
    ? parsed.supplements
        .filter((s): s is SupplementItem => Boolean(s && typeof s === 'object' && typeof s.name === 'string' && s.name.trim()))
        .map((s) => ({
          id: typeof s.id === 'string' && s.id ? s.id : `sup_${Math.random().toString(36).slice(2, 7)}`,
          name: s.name.trim().slice(0, 40),
          dose: typeof s.dose === 'string' ? s.dose.trim().slice(0, 30) : '',
          timeHint: typeof s.timeHint === 'string' ? s.timeHint.trim().slice(0, 24) : '',
        }))
    : [];

  return {
    ...def,
    ...parsed,
    onboardingCompleted,
    selectedDate: typeof parsed.selectedDate === 'string' && parsed.selectedDate ? parsed.selectedDate : def.selectedDate,
    profile: { ...def.profile, ...(parsed.profile || {}), targetWeight },
    reminder: { ...def.reminder, ...(parsed.reminder || {}) },
    days: mergedDays,
    weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : def.weightLogs,
    customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
    favoriteMeals: Array.isArray(parsed.favoriteMeals) ? parsed.favoriteMeals : [],
    waterPresets: normalizeWaterPresets(parsed.waterPresets),
    supplements: normalizedSupplements,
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
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return normalizeParsedAppState(parsed);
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
  const targetCalories = Math.max(1200, Math.round(tdee + goalCfg.calDelta));

  let proteinGrams = Math.round(weight * goalCfg.proteinPerKg);
  let fatGrams = Math.round(weight * goalCfg.fatPerKg);

  const maxProtFatKcal = targetCalories * 0.85;
  if (proteinGrams * 4 + fatGrams * 9 > maxProtFatKcal) {
    proteinGrams = Math.round((targetCalories * 0.3) / 4);
    fatGrams = Math.round((targetCalories * 0.25) / 9);
  }

  const carbKcal = Math.max(200, targetCalories - proteinGrams * 4 - fatGrams * 9);
  const carbGrams = Math.round(carbKcal / 4);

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
  const activeSupIds = new Set(supplements.map((s) => s.id));

  for (const [iso, day] of Object.entries(days)) {
    if (!iso.startsWith(prefix) || !day) continue;
    const foods = Array.isArray(day.foods) ? day.foods : [];
    const water = Math.max(0, Number(day.water) || 0);
    const taken = Array.isArray(day.takenSupplements)
      ? day.takenSupplements.filter((id) => activeSupIds.has(id))
      : [];

    if (foods.length > 0 || water > 0 || taken.length > 0) {
      activeDays += 1;
    }

    let dayKcal = 0;
    let dayProt = 0;
    let dayCarb = 0;
    let dayFat = 0;
    for (const f of foods) {
      dayKcal += Number(f.calories) || 0;
      dayProt += Number(f.protein) || 0;
      dayCarb += Number(f.carbs) || 0;
      dayFat += Number(f.fat) || 0;
    }

    if (foods.length > 0) {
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

    if (activeSupIds.size > 0 && taken.length >= activeSupIds.size) {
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

export function computeConsistencyAchievements(state: AppState): ConsistencyAchievement[] {
  const targets = calculateNutritionTargets(state.profile);
  const foodDates: string[] = [];
  const waterGoalDates: string[] = [];
  let proteinHitDays = 0;
  let perfectDays = 0;

  for (const [iso, day] of Object.entries(state.days)) {
    if (!day) continue;
    const foods = Array.isArray(day.foods) ? day.foods : [];
    const water = Math.max(0, Number(day.water) || 0);

    let dayKcal = 0;
    let dayProt = 0;
    for (const f of foods) {
      dayKcal += Number(f.calories) || 0;
      dayProt += Number(f.protein) || 0;
    }

    if (foods.length > 0) {
      foodDates.push(iso);
    }

    const calHit =
      dayKcal > 0 &&
      dayKcal >= targets.targetCalories * 0.9 &&
      dayKcal <= targets.targetCalories * 1.1;
    const protHit = targets.proteinGrams > 0 && dayProt >= targets.proteinGrams;
    const waterHit = targets.waterTarget > 0 && water >= targets.waterTarget;

    if (waterHit) {
      waterGoalDates.push(iso);
    }
    if (protHit) {
      proteinHitDays += 1;
    }
    if (calHit && protHit && waterHit) {
      perfectDays += 1;
    }
  }

  foodDates.sort();
  waterGoalDates.sort();

  const bestWaterStreak = getLongestConsecutiveStreak(waterGoalDates);
  const bestFoodStreak = getLongestConsecutiveStreak(foodDates);
  const weightCount = state.weightLogs.length;

  return [
    {
      id: 'first_day',
      title: 'Primeiro Registro',
      description: 'Registre suas refeições em pelo menos 1 dia.',
      current: Math.min(1, foodDates.length),
      target: 1,
      unitLabel: 'dia',
      unlocked: foodDates.length >= 1,
      tone: 'emerald',
    },
    {
      id: 'water_first',
      title: 'Meta de Água Batida',
      description: 'Complete 100% da sua meta diária de água em um dia.',
      current: Math.min(1, waterGoalDates.length),
      target: 1,
      unitLabel: 'dia',
      unlocked: waterGoalDates.length >= 1,
      tone: 'sky',
    },
    {
      id: 'water_streak_5',
      title: '5 Dias Seguidos de Água',
      description: 'Bata 100% da hidratação por 5 dias consecutivos.',
      current: Math.min(5, bestWaterStreak),
      target: 5,
      unitLabel: 'dias',
      unlocked: bestWaterStreak >= 5,
      tone: 'sky',
    },
    {
      id: 'protein_3',
      title: 'Proteína em Dia',
      description: 'Atinja a meta diária de proteína em 3 dias.',
      current: Math.min(3, proteinHitDays),
      target: 3,
      unitLabel: 'dias',
      unlocked: proteinHitDays >= 3,
      tone: 'rose',
    },
    {
      id: 'food_streak_7',
      title: 'Semana Completa',
      description: 'Registre refeições por 7 dias seguidos sem falhar.',
      current: Math.min(7, bestFoodStreak),
      target: 7,
      unitLabel: 'dias',
      unlocked: bestFoodStreak >= 7,
      tone: 'emerald',
    },
    {
      id: 'days_14',
      title: 'Rotina Firme (14 Dias)',
      description: 'Alcance 14 dias totais com refeições registradas.',
      current: Math.min(14, foodDates.length),
      target: 14,
      unitLabel: 'dias',
      unlocked: foodDates.length >= 14,
      tone: 'emerald',
    },
    {
      id: 'weigh_3',
      title: 'Acompanhando o Peso',
      description: 'Registre pelo menos 3 pesagens na aba Evolução.',
      current: Math.min(3, weightCount),
      target: 3,
      unitLabel: 'pesagens',
      unlocked: weightCount >= 3,
      tone: 'amber',
    },
    {
      id: 'perfect_day',
      title: 'Dia Perfeito (3/3)',
      description: 'Bata calorias, proteína e água no mesmo dia.',
      current: Math.min(1, perfectDays),
      target: 1,
      unitLabel: 'dia',
      unlocked: perfectDays >= 1,
      tone: 'amber',
    },
  ];
}

