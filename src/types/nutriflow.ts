export type TabKey = 'dashboard' | 'weight' | 'profile';

export type BiologicalSex = 'male' | 'female';

export type GoalKey = 'lose_light' | 'lose_intense' | 'maintain' | 'recomp' | 'gain';

export type MealCategory = 'Café da Manhã' | 'Almoço' | 'Jantar' | 'Lanches';

export type FoodUnit = 'g' | 'un' | 'ml';

export type WorkoutCategory =
  | 'musculacao'
  | 'corrida'
  | 'caminhada'
  | 'ciclismo'
  | 'hiit'
  | 'futebol'
  | 'natacao'
  | 'outro';

export interface WorkoutLog {
  id: string;
  name: string;
  category: WorkoutCategory;
  durationMin: number;
  caloriesBurned: number;
}

export interface FastingState {
  isFasting: boolean;
  protocolHours: number;
  startedAt: number;
  lastCompletedMinutes: number;
  lastCompletedAt: number;
}

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface WeeklyPlanItem {
  id: string;
  dayOfWeek: WeekdayIndex;
  meal: MealCategory;
  name: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export type ProgressPhotoPose = 'frente' | 'lado' | 'costas';

export interface ProgressPhotoEntry {
  id: string;
  date: string;
  pose: ProgressPhotoPose;
  weightKg?: number;
  note: string;
  dataUrl: string;
  createdAt: number;
}

export type BottleSizeMl = 500 | 750 | 1000;

export interface UserProfile {
  name: string;
  sex: BiologicalSex;
  age: number;
  weight: number;
  height: number;
  activity: number;
  goal: GoalKey;
  waterTarget: number;
  bottleSizeMl?: BottleSizeMl;
  targetWeight?: number;
  workoutCalorieCredit?: boolean;
  manualTargetsEnabled?: boolean;
  manualCalories?: number;
  manualProtein?: number;
  manualCarbs?: number;
  manualFat?: number;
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
  time?: string;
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
  workouts?: WorkoutLog[];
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
  fasting: FastingState;
  selectedDate: string;
  days: Record<string, DayData>;
  weightLogs: WeightLog[];
  bodyMeasurements: BodyMeasurementLog[];
  customFoods: FoodCatalogItem[];
  favoriteMeals: FavoriteMeal[];
  weeklyPlan: WeeklyPlanItem[];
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
  isManualMacros?: boolean;
}

export type BannerMode = 'water' | 'info' | 'sync' | 'success' | 'download' | 'error';

export type FeedbackCallback = (title: string, message: string, mode?: BannerMode) => void;

export interface AlertBannerState {
  visible: boolean;
  title: string;
  message: string;
  mode: BannerMode;
  undoLabel?: string;
}
