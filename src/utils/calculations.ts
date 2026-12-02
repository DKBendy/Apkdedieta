import { GOAL_CONFIG } from '../data/foods';
import type { AppState, NutritionTargets, UserProfile } from '../types/nutriflow';

export const STORAGE_KEY = 'nutriflow_data_v1';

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
      },
    },
    weightLogs: [],
    customFoods: [],
    favoriteMeals: [],
  };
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
        };
      }
    }
  }
  if (!mergedDays[def.selectedDate]) {
    mergedDays[def.selectedDate] = { water: 0, foods: [] };
  }

  return {
    ...def,
    ...parsed,
    onboardingCompleted,
    selectedDate: typeof parsed.selectedDate === 'string' && parsed.selectedDate ? parsed.selectedDate : def.selectedDate,
    profile: { ...def.profile, ...(parsed.profile || {}) },
    reminder: { ...def.reminder, ...(parsed.reminder || {}) },
    days: mergedDays,
    weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : def.weightLogs,
    customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
    favoriteMeals: Array.isArray(parsed.favoriteMeals) ? parsed.favoriteMeals : [],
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
    return [
      { label: '½ copo (100ml)', value: 100 },
      { label: '1 xícara (180ml)', value: 180 },
      { label: '1 copo (200ml)', value: 200 },
      { label: '1 caneca (300ml)', value: 300 },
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
