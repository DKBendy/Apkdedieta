export type TabKey = 'dashboard' | 'bmi' | 'weight' | 'profile';

export type BiologicalSex = 'male' | 'female';

export type GoalKey = 'lose_light' | 'lose_intense' | 'maintain' | 'recomp' | 'gain';

export type MealCategory = 'Café da Manhã' | 'Almoço' | 'Jantar' | 'Lanches';

export type FoodUnit = 'g' | 'un' | 'ml';

export interface UserProfile {
  name: string;
  sex: BiologicalSex;
  age: number;
  weight: number;
  height: number;
  activity: number;
  goal: GoalKey;
  waterTarget: number;
}

export interface ReminderSettings {
  enabled: boolean;
  intervalMinutes: number;
  quietHoursEnabled: boolean;
  startHour: number;
  endHour: number;
}

export type ExportActionMode = 'save_and_share' | 'save_only';

export interface FoodCatalogItem {
  id: string;
  name: string;
  unit: FoodUnit;
  step: number;
  quick: number[];
  calPer100: number;
  protPer100: number;
  carbPer100: number;
  fatPer100: number;
  keywords?: string[];
}

export interface LoggedFoodItem {
  id: string;
  meal: MealCategory;
  name: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FavoriteMealItem {
  name: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FavoriteMeal {
  id: string;
  name: string;
  defaultMeal: MealCategory;
  items: FavoriteMealItem[];
}

export interface DayData {
  water: number;
  foods: LoggedFoodItem[];
}

export interface WeightLog {
  date: string;
  weight: number;
  note: string;
}

export interface AppState {
  onboardingCompleted: boolean;
  profile: UserProfile;
  reminder: ReminderSettings;
  selectedDate: string;
  days: Record<string, DayData>;
  weightLogs: WeightLog[];
  customFoods: FoodCatalogItem[];
  favoriteMeals: FavoriteMeal[];
}

export interface GoalConfigItem {
  label: string;
  badge: string;
  calDelta: number;
  proteinPerKg: number;
  fatPerKg: number;
  advice: string;
  eatMore: string;
  avoid: string;
}

export interface NutritionTargets {
  tmb: number;
  tdee: number;
  targetCalories: number;
  proteinGrams: number;
  carbGrams: number;
  fatGrams: number;
  recommendedWater: number;
  waterTarget: number;
  goalCfg: GoalConfigItem;
}

export interface AlertBannerState {
  visible: boolean;
  title: string;
  message: string;
  mode: 'water' | 'info';
}
