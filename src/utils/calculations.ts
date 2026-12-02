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
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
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

    return {
      ...def,
      ...parsed,
      onboardingCompleted,
      profile: { ...def.profile, ...(parsed.profile || {}) },
      reminder: { ...def.reminder, ...(parsed.reminder || {}) },
      days: parsed.days || def.days,
      weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : def.weightLogs,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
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
