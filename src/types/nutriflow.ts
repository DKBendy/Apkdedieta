export type TabKey = 'dashboard' | 'weight' | 'guides' | 'bmi' | 'profile';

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
  targetWeight?: number;
}

export interface WaterPreset {
  ml: number;
  label: string;
}

export interface SupplementItem {
  id: string;
  name: string;
  dose: string;
  timeHint?: string;
}

export type FoodCategoryFilter =
  | 'todos'
  | 'carnes_ovos'
  | 'paes_graos'
  | 'frutas_verduras'
  | 'bebidas'
  | 'salvos';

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
  takenSupplements?: string[];
}

export interface WeightLog {
  date: string;
  weight: number;
  note: string;
}

export interface BodyMeasurementLog {
  id: string;
  date: string;
  waistCm?: number;
  abdomenCm?: number;
  hipCm?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  note: string;
}

export type ShoppingCategory =
  | 'proteinas'
  | 'carbos'
  | 'frutas_legumes'
  | 'laticinios'
  | 'outros';

export interface ShoppingListItem {
  id: string;
  name: string;
  quantityHint: string;
  category: ShoppingCategory;
  checked: boolean;
  source: 'auto' | 'manual';
}

export interface AppState {
  onboardingCompleted: boolean;
  profile: UserProfile;
  reminder: ReminderSettings;
  selectedDate: string;
  days: Record<string, DayData>;
  weightLogs: WeightLog[];
  bodyMeasurements: BodyMeasurementLog[];
  customFoods: FoodCatalogItem[];
  favoriteMeals: FavoriteMeal[];
  waterPresets: WaterPreset[];
  supplements: SupplementItem[];
  shoppingList: ShoppingListItem[];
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
