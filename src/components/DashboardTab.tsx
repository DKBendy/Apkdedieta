import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellRing,
  Bookmark,
  BookmarkPlus,
  Calculator,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  Droplets,
  Flame,
  Lightbulb,
  MoreHorizontal,
  Pencil,
  Pill,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import { FOOD_CATALOG, MEAL_CATEGORIES } from '../data/foods';
import type {
  BottleSizeMl,
  DayData,
  FavoriteMeal,
  FeedbackCallback,
  FoodCatalogItem,
  FoodCategoryFilter,
  FoodUnit,
  LoggedFoodItem,
  MealCategory,
  NutritionTargets,
  ReminderSettings,
  SupplementItem,
  WaterPreset,
  WeightLog,
  WorkoutLog,
} from '../types/nutriflow';
import {
  computeActiveStreaks,
  computeSimpleRemainingFoodSuggestions,
  expandSupplementChecklist,
  formatDateBR,
  getCurrentTimeHHMM,
  getDayWheySupplementExtras,
  getDeduplicatedPortionChips,
  getDefaultMealByLocalHour,
  getFoodCatalogCategory,
  getPendingWheySummary,
  getPreviousDateISO,
  getRecentFoodShortcuts,
  getTodayISO,
  isCreatineSupplementName,
  normalizeSearchText,
  type RecentFoodShortcut,
} from '../utils/calculations';
import { searchFoodWithAI } from '../utils/foodSearch';
import {
  analyzeMealInput,
  applyCatalogItemToAnalyzedItem,
  compressMealImageFile,
  recalculateAnalyzedItemQuantity,
  saveLearnedMealCorrection,
  type AnalyzedMealItem,
} from '../utils/mealAnalyzer';
import {
  APK_LATEST_DOWNLOAD_URL,
  checkLatestApkRelease,
  getInstalledAppVersionInfo,
  isRemoteReleaseNewer,
} from '../utils/appUpdate';
import { isRunningInCapacitorNative } from '../utils/notifications';
import { SmartMacroSuggestionsModal } from './ExtraModals';
import {
  CompareFoodsModal,
  CopyMealModal,
  CustomFoodsModal,
  EditLoggedFoodModal,
  FavoriteMealsModal,
  SaveFavoriteModal,
  SupplementsModal,
  WaterPresetsModal,
  WaterReminderModal,
} from './FoodModals';
import { WorkoutModal, WorkoutSummaryQuickButton } from './WorkoutFastingModals';
import { ThemedSelect } from './ThemedPickers';
import type { CloudSyncStatus } from './ProfileTab';

interface DashboardTabProps {
  selectedDate: string;
  todayISO?: string;
  dayData: DayData;
  days: Record<string, DayData>;
  weightLogs?: WeightLog[];
  yesterdayFoodsCount: number;
  targets: NutritionTargets;
  userWeightKg: number;
  reminder: ReminderSettings;
  customFoods: FoodCatalogItem[];
  favoriteMeals: FavoriteMeal[];
  waterPresets: WaterPreset[];
  bottleSizeMl?: BottleSizeMl;
  supplements: SupplementItem[];
  supplementTakenTimes?: Record<string, string>;
  lastWaterAddedMl?: number;
  workoutCalorieCredit: boolean;
  isOffline?: boolean;
  cloudConnected?: boolean;
  cloudSyncStatus?: CloudSyncStatus;
  cloudSyncError?: string | null;
  cloudLastSyncedLabel?: string;
  cloudHydrating?: boolean;
  onForceCloudSync?: () => void;
  onGoToWeighIn?: () => void;
  pendingFoodSelection?: { foodId: string; qty: number; nonce: number } | null;
  onPendingFoodSelectionConsumed?: () => void;
  pendingShortcutAction?: { type: 'workout'; nonce: number } | null;
  onPendingShortcutConsumed?: () => void;
  closeModalsSignal: number;
  onHasOpenModalChange: (hasOpenModal: boolean) => void;
  onSaveSearchedFood: (item: FoodCatalogItem) => string;
  onUpdateCustomFood: (item: FoodCatalogItem) => void;
  onDeleteCustomFood: (foodId: string) => void;
  onAddWater: (ml: number) => void;
  onUndoLastWater?: () => void;
  onResetWater: () => void;
  onUpdateWaterPresets: (next: WaterPreset[]) => void;
  onAddSupplement: (item: Omit<SupplementItem, 'id'>) => void;
  onRemoveSupplement: (id: string) => void;
  onToggleSupplementTaken: (id: string) => void;
  onMarkSupplementsCombo: (doseIds: string[]) => void;
  onToggleReminder: (enabled: boolean) => void;
  onChangeReminderInterval: (minutes: number) => void;
  onUpdateQuietHours: (quietHoursEnabled: boolean, startHour: number, endHour: number) => void;
  onRequestPushPermission: () => void;
  onTestReminder: () => void;
  onAddFood: (item: LoggedFoodItem) => void;
  onAddMultipleFoods: (items: LoggedFoodItem[]) => void;
  onUpdateLoggedFood: (item: LoggedFoodItem) => void;
  onRequestRemoveFood: (item: LoggedFoodItem) => void;
  onRequestClearTodayFoods: () => void;
  onCopyFromYesterday: () => void;
  onCopyMealFromDate: (sourceDate: string, sourceMeal: MealCategory, targetMeal: MealCategory) => void;
  onSaveFavoriteMeal: (name: string, defaultMeal: MealCategory, items: LoggedFoodItem[]) => void;
  onApplyFavoriteMeal: (fav: FavoriteMeal, targetMeal: MealCategory) => void;
  onDeleteFavoriteMeal: (favId: string) => void;
  onToggleWorkoutCalorieCredit: (enabled: boolean) => void;
  onAddWorkout: (entry: Omit<WorkoutLog, 'id'>) => void;
  onUpdateWorkout: (updated: WorkoutLog) => void;
  onRemoveWorkout: (id: string) => void;
  onFeedback?: FeedbackCallback;
}

const CATEGORY_FILTERS: { id: FoodCategoryFilter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'carnes_ovos', label: 'Carnes e Ovos' },
  { id: 'paes_graos', label: 'Pães e Grãos' },
  { id: 'frutas_verduras', label: 'Frutas e Verduras' },
  { id: 'bebidas', label: 'Bebidas e Lácteos' },
  { id: 'salvos', label: 'Salvos' },
];

const formatProteinGramsBR = (value: number): string => {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', ',');
};

export const DashboardTab: React.FC<DashboardTabProps> = ({
  selectedDate,
  todayISO: todayISOProp,
  dayData,
  days,
  weightLogs = [],
  yesterdayFoodsCount,
  targets,
  userWeightKg,
  reminder,
  customFoods,
  favoriteMeals,
  waterPresets,
  bottleSizeMl = 500,
  supplements,
  supplementTakenTimes = {},
  lastWaterAddedMl = 0,
  workoutCalorieCredit,
  isOffline = false,
  cloudConnected = false,
  cloudSyncStatus = 'local',
  cloudSyncError,
  cloudLastSyncedLabel,
  cloudHydrating = false,
  onForceCloudSync,
  onGoToWeighIn,
  pendingFoodSelection,
  onPendingFoodSelectionConsumed,
  pendingShortcutAction,
  onPendingShortcutConsumed,
  closeModalsSignal,
  onHasOpenModalChange,
  onSaveSearchedFood,
  onUpdateCustomFood,
  onDeleteCustomFood,
  onAddWater,
  onUndoLastWater,
  onResetWater,
  onUpdateWaterPresets,
  onAddSupplement,
  onRemoveSupplement,
  onToggleSupplementTaken,
  onMarkSupplementsCombo,
  onToggleReminder,
  onChangeReminderInterval,
  onUpdateQuietHours,
  onRequestPushPermission,
  onTestReminder,
  onAddFood,
  onAddMultipleFoods,
  onUpdateLoggedFood,
  onRequestRemoveFood,
  onRequestClearTodayFoods,
  onCopyFromYesterday,
  onCopyMealFromDate,
  onSaveFavoriteMeal,
  onApplyFavoriteMeal,
  onDeleteFavoriteMeal,
  onToggleWorkoutCalorieCredit,
  onAddWorkout,
  onUpdateWorkout,
  onRemoveWorkout,
  onFeedback,
}) => {
  const [nativeUpdateNotice, setNativeUpdateNotice] = useState<{
    version: string;
    downloadUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!isRunningInCapacitorNative()) return;
    let active = true;
    const DISMISS_KEY = 'nutriflow_dismissed_apk_banner_v1';
    void Promise.all([getInstalledAppVersionInfo(), checkLatestApkRelease(false)]).then(
      ([localInfo, releaseRes]) => {
        if (!active || !releaseRes.ok || !releaseRes.release.version) return;
        const newer = isRemoteReleaseNewer(releaseRes.release, localInfo);
        if (newer !== true) return;
        try {
          if (localStorage.getItem(DISMISS_KEY) === releaseRes.release.version) return;
        } catch {
          // Ignore storage read error
        }
        setNativeUpdateNotice({
          version: releaseRes.release.version,
          downloadUrl: releaseRes.release.downloadUrl || APK_LATEST_DOWNLOAD_URL,
        });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const handleDismissNativeUpdateNotice = () => {
    if (!nativeUpdateNotice) return;
    try {
      localStorage.setItem('nutriflow_dismissed_apk_banner_v1', nativeUpdateNotice.version);
    } catch {
      // Ignore storage error
    }
    setNativeUpdateNotice(null);
  };
  const activeTodayISO = todayISOProp || getTodayISO();
  const isSelectedToday = selectedDate === activeTodayISO;
  const selectedShortDateBR = useMemo(() => {
    const parts = selectedDate.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}` : formatDateBR(selectedDate);
  }, [selectedDate]);
  const [dismissedWeighInDate, setDismissedWeighInDate] = useState<string>(() => {
    try {
      return localStorage.getItem('nutriflow_dismissed_weighin_chip_v1') || '';
    } catch {
      return '';
    }
  });
  const [customWater, setCustomWater] = useState('');
  const mealManuallyEditedRef = useRef(false);
  const prevTodayMealRef = useRef(activeTodayISO);
  const [mealCategory, setMealCategory] = useState<MealCategory>(() => getDefaultMealByLocalHour());
  const [foodTime, setFoodTime] = useState<string>(() => getCurrentTimeHHMM());
  const [showSimpleSuggestions, setShowSimpleSuggestions] = useState(false);
  const [foodsOverflowOpen, setFoodsOverflowOpen] = useState(false);
  const foodsOverflowRef = useRef<HTMLDivElement | null>(null);

  const handleDismissWeighInChip = () => {
    try {
      localStorage.setItem('nutriflow_dismissed_weighin_chip_v1', activeTodayISO);
    } catch {
      // Ignore storage write error
    }
    setDismissedWeighInDate(activeTodayISO);
  };

  useEffect(() => {
    setFoodTime(getCurrentTimeHHMM());
    if (prevTodayMealRef.current !== activeTodayISO) {
      prevTodayMealRef.current = activeTodayISO;
      mealManuallyEditedRef.current = false;
    }
    if (!mealManuallyEditedRef.current) {
      setMealCategory(getDefaultMealByLocalHour());
    }
  }, [selectedDate, activeTodayISO]);

  useEffect(() => {
    if (!foodsOverflowOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (foodsOverflowRef.current && !foodsOverflowRef.current.contains(e.target as Node)) {
        setFoodsOverflowOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFoodsOverflowOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [foodsOverflowOpen]);
  const [loggerMode, setLoggerMode] = useState<'catalog' | 'smart' | 'online' | 'manual'>('catalog');
  const [loggerHighlighted, setLoggerHighlighted] = useState(false);
  const foodLoggerRef = useRef<HTMLDivElement | null>(null);
  const smartPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const isCustomMode = loggerMode === 'manual';
  const [searchFilter, setSearchFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FoodCategoryFilter>('todos');
  const [selectedCatalogId, setSelectedCatalogId] = useState(FOOD_CATALOG[0].id);
  const [activeAiFood, setActiveAiFood] = useState<FoodCatalogItem | null>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const [smartMealText, setSmartMealText] = useState('');
  const [smartImage, setSmartImage] = useState<{
    base64: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    previewDataUrl: string;
  } | null>(null);
  const [smartAnalyzing, setSmartAnalyzing] = useState(false);
  const [smartStatus, setSmartStatus] = useState<{
    message: string;
    type: 'info' | 'success' | 'error';
  } | null>(null);
  const [smartDetectedItems, setSmartDetectedItems] = useState<AnalyzedMealItem[]>([]);
  const [smartClarifyingQuestion, setSmartClarifyingQuestion] = useState<string | null>(null);
  const [smartClarificationReply, setSmartClarificationReply] = useState('');
  const [swappingItemId, setSwappingItemId] = useState<string | null>(null);
  const [swapSearch, setSwapSearch] = useState('');
  const [smartUserSwappedIds, setSmartUserSwappedIds] = useState<Set<string>>(() => new Set());

  const [editingLoggedItem, setEditingLoggedItem] = useState<LoggedFoodItem | null>(null);
  const [customFoodsOpen, setCustomFoodsOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [savingFavoriteMeal, setSavingFavoriteMeal] = useState<MealCategory | null>(null);
  const [copyMealState, setCopyMealState] = useState<{ open: boolean; initialMeal: MealCategory | null }>({
    open: false,
    initialMeal: null,
  });
  const [waterPresetsOpen, setWaterPresetsOpen] = useState(false);
  const [waterReminderOpen, setWaterReminderOpen] = useState(false);
  const [supplementsModalOpen, setSupplementsModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [smartSuggestionsOpen, setSmartSuggestionsOpen] = useState(false);
  const [workoutModalOpen, setWorkoutModalOpen] = useState(false);

  const hasAnyModalOpen = Boolean(
    editingLoggedItem ||
      customFoodsOpen ||
      favoritesOpen ||
      savingFavoriteMeal ||
      copyMealState.open ||
      waterPresetsOpen ||
      waterReminderOpen ||
      supplementsModalOpen ||
      compareModalOpen ||
      smartSuggestionsOpen ||
      workoutModalOpen,
  );

  useEffect(() => {
    onHasOpenModalChange(hasAnyModalOpen);
  }, [hasAnyModalOpen, onHasOpenModalChange]);

  useEffect(() => {
    if (closeModalsSignal === 0) return;
    setEditingLoggedItem(null);
    setCustomFoodsOpen(false);
    setFavoritesOpen(false);
    setSavingFavoriteMeal(null);
    setCopyMealState({ open: false, initialMeal: null });
    setWaterPresetsOpen(false);
    setWaterReminderOpen(false);
    setSupplementsModalOpen(false);
    setCompareModalOpen(false);
    setSmartSuggestionsOpen(false);
    setWorkoutModalOpen(false);
  }, [closeModalsSignal]);

  const [customFoodName, setCustomFoodName] = useState('');
  const [customBaseCal, setCustomBaseCal] = useState('150');
  const [customUnitType, setCustomUnitType] = useState<FoodUnit>('g');
  const [quantity, setQuantity] = useState('100');

  const customIdsSet = useMemo(() => new Set(customFoods.map((c) => c.id)), [customFoods]);

  const fullCatalog = useMemo(() => {
    const seen = new Set<string>();
    const combined: FoodCatalogItem[] = [];
    for (const item of [...customFoods, ...FOOD_CATALOG]) {
      const key = normalizeSearchText(item.name);
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    }
    return combined;
  }, [customFoods]);

  const recentFoodRankMap = useMemo(() => {
    const map = new Map<string, number>();
    const sortedDates = Object.keys(days).sort((a, b) => b.localeCompare(a));
    let rank = 0;
    for (const iso of sortedDates) {
      const dayFoods = days[iso]?.foods || [];
      for (let i = dayFoods.length - 1; i >= 0; i--) {
        const norm = normalizeSearchText(dayFoods[i].name);
        if (norm && !map.has(norm)) {
          map.set(norm, rank++);
        }
        const baseNorm = norm.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
        if (baseNorm.length >= 4 && !map.has(baseNorm)) {
          map.set(baseNorm, rank - 1);
        }
      }
    }
    return map;
  }, [days]);

  const getCatalogItemRecentRank = (item: FoodCatalogItem): number | undefined => {
    const norm = normalizeSearchText(item.name);
    const exact = recentFoodRankMap.get(norm);
    if (exact !== undefined) return exact;
    const base = norm.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    if (base.length >= 4) {
      return recentFoodRankMap.get(base);
    }
    return undefined;
  };

  const recentFoodShortcuts = useMemo(() => getRecentFoodShortcuts(days, 6), [days]);

  const targetMealForQuickAdd: MealCategory = MEAL_CATEGORIES.some(
    (m) => m.value === mealCategory,
  )
    ? mealCategory
    : getDefaultMealByLocalHour();

  const filteredCatalog = useMemo(() => {
    const q = normalizeSearchText(searchFilter);
    const matches = fullCatalog.filter((item) => {
      if (categoryFilter === 'salvos' && !customIdsSet.has(item.id)) {
        return false;
      }
      if (
        categoryFilter !== 'todos' &&
        categoryFilter !== 'salvos' &&
        getFoodCatalogCategory(item) !== categoryFilter
      ) {
        return false;
      }
      if (q && !normalizeSearchText(item.name).includes(q)) {
        return false;
      }
      return true;
    });
    if (recentFoodRankMap.size === 0) return matches;
    const recentItems: Array<{ item: FoodCatalogItem; rank: number }> = [];
    const regularItems: FoodCatalogItem[] = [];
    for (const item of matches) {
      const norm = normalizeSearchText(item.name);
      const base = norm.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
      const rank =
        recentFoodRankMap.get(norm) ??
        (base.length >= 4 ? recentFoodRankMap.get(base) : undefined);
      if (rank !== undefined) {
        recentItems.push({ item, rank });
      } else {
        regularItems.push(item);
      }
    }
    recentItems.sort((a, b) => a.rank - b.rank);
    return [...recentItems.map((entry) => entry.item), ...regularItems];
  }, [searchFilter, categoryFilter, fullCatalog, customIdsSet, recentFoodRankMap]);

  const activeTemplate: FoodCatalogItem = useMemo(() => {
    if (isCustomMode) {
      const name = customFoodName.trim() || 'Alimento manual';
      const baseCal = Math.max(1, Number(customBaseCal) || 100);
      const estProt = Math.round((baseCal * 0.15) / 4);
      const estCarb = Math.round((baseCal * 0.55) / 4);
      const estFat = Math.max(0, Math.round((baseCal - estProt * 4 - estCarb * 4) / 9));
      return {
        id: 'custom_manual',
        name,
        unit: customUnitType,
        step: customUnitType === 'un' ? 1 : 50,
        quick: customUnitType === 'un' ? [1, 2, 3] : [50, 100, 150, 200],
        calPer100: baseCal,
        protPer100: estProt,
        carbPer100: estCarb,
        fatPer100: estFat,
      };
    }
    if (activeAiFood) return activeAiFood;
    return (
      filteredCatalog.find((i) => i.id === selectedCatalogId) ||
      filteredCatalog[0] ||
      fullCatalog[0]
    );
  }, [isCustomMode, customFoodName, customBaseCal, customUnitType, activeAiFood, filteredCatalog, selectedCatalogId, fullCatalog]);

  const numericQty = Math.max(0, Number(quantity) || 0);
  const factor = activeTemplate.unit === 'un' ? numericQty : numericQty / 100;
  const previewKcal = Math.round(activeTemplate.calPer100 * factor);
  const previewProt = Math.round(activeTemplate.protPer100 * factor * 10) / 10;
  const previewCarb = Math.round(activeTemplate.carbPer100 * factor * 10) / 10;
  const previewFat = Math.round(activeTemplate.fatPer100 * factor * 10) / 10;

  const totals = useMemo(() => {
    const wheyExtras = getDayWheySupplementExtras(dayData, supplements);
    let kcal = wheyExtras.calories;
    let prot = wheyExtras.protein;
    let carb = 0;
    let fat = 0;
    for (const f of dayData.foods) {
      kcal += Number(f.calories) || 0;
      prot += Number(f.protein) || 0;
      carb += Number(f.carbs) || 0;
      fat += Number(f.fat) || 0;
    }
    return {
      kcal: Math.round(kcal),
      prot: Math.round(prot * 10) / 10,
      carb: Math.round(carb * 10) / 10,
      fat: Math.round(fat * 10) / 10,
    };
  }, [dayData, supplements]);

  const dayWorkouts = useMemo(() => dayData.workouts || [], [dayData.workouts]);
  const burnedKcal = useMemo(
    () => dayWorkouts.reduce((acc, w) => acc + (Number(w.caloriesBurned) || 0), 0),
    [dayWorkouts],
  );
  const effectiveCalorieTarget =
    targets.targetCalories + (workoutCalorieCredit ? burnedKcal : 0);

  const calDiff = effectiveCalorieTarget - totals.kcal;
  const calPct = Math.min(100, Math.round((totals.kcal / Math.max(1, effectiveCalorieTarget)) * 100));

  const proteinTarget = Number(targets.proteinGrams) || 0;
  const proteinDiff = Math.round((proteinTarget - totals.prot) * 10) / 10;
  const pendingWhey = useMemo(
    () =>
      isSelectedToday
        ? getPendingWheySummary(dayData, supplements)
        : { dosesCount: 0, proteinG: 0, calories: 0 },
    [isSelectedToday, dayData, supplements],
  );
  const proteinHeroState = useMemo(() => {
    if (proteinTarget <= 0) return null;
    const consumedLabel = formatProteinGramsBR(totals.prot);
    const targetLabel = formatProteinGramsBR(proteinTarget);
    if (proteinDiff > 0) {
      let wheyPendingLine: string | null = null;
      if (pendingWhey.dosesCount > 0 && pendingWhey.proteinG > 0) {
        const doseLabel =
          pendingWhey.dosesCount === 1
            ? '1 dose pendente'
            : `${pendingWhey.dosesCount} doses pendentes`;
        const pendingProtLabel = formatProteinGramsBR(pendingWhey.proteinG);
        const remainingAfterWhey = Math.max(
          0,
          Math.round((proteinDiff - pendingWhey.proteinG) * 10) / 10,
        );
        wheyPendingLine =
          remainingAfterWhey <= 0
            ? `Whey de hoje: ${doseLabel} (${pendingProtLabel} g) · cobre o que falta`
            : `Whey de hoje: ${doseLabel} (${pendingProtLabel} g) · depois dele faltam ${remainingAfterWhey.toFixed(1).replace('.', ',')} g`;
      }
      return {
        achieved: false,
        primaryText: `Faltam ${formatProteinGramsBR(proteinDiff)} g de proteína`,
        subText: `${consumedLabel} de ${targetLabel} g`,
        wheyPendingLine,
      };
    }
    if (proteinDiff === 0) {
      return {
        achieved: true,
        primaryText: 'Proteína do dia alcançada ✓',
        subText: `${consumedLabel} de ${targetLabel} g`,
        wheyPendingLine: null as string | null,
      };
    }
    return {
      achieved: true,
      primaryText: `Proteína do dia alcançada ✓ (+${formatProteinGramsBR(Math.abs(proteinDiff))} g)`,
      subText: `${consumedLabel} de ${targetLabel} g`,
      wheyPendingLine: null as string | null,
    };
  }, [proteinTarget, totals.prot, proteinDiff, pendingWhey]);

  const water = Number(dayData.water) || 0;
  const waterPct = Math.min(100, Math.round((water / Math.max(1, targets.waterTarget)) * 100));
  const estimatedBottlesCount = water / bottleSizeMl;
  const estimatedBottlesLabel = Number.isInteger(estimatedBottlesCount)
    ? String(estimatedBottlesCount)
    : estimatedBottlesCount.toFixed(1).replace('.', ',');

  const secondaryWaterPresets = useMemo(
    () =>
      waterPresets.filter((btn) => {
        if (btn.ml === bottleSizeMl) return false;
        const normLabel = normalizeSearchText(btn.label);
        if (
          (btn.ml === 500 || btn.ml === 600) &&
          (normLabel.startsWith('garraf') ||
            normLabel === `${btn.ml}ml` ||
            normLabel === `${btn.ml} ml`)
        ) {
          return false;
        }
        return true;
      }),
    [waterPresets, bottleSizeMl],
  );

  const simpleSuggestions = useMemo(
    () =>
      computeSimpleRemainingFoodSuggestions({
        remKcal: calDiff,
        remProt: targets.proteinGrams - totals.prot,
        remCarb: targets.carbGrams - totals.carb,
        remFat: targets.fatGrams - totals.fat,
        pendingWhey,
        catalog: fullCatalog,
      }),
    [
      calDiff,
      targets.proteinGrams,
      totals.prot,
      targets.carbGrams,
      totals.carb,
      targets.fatGrams,
      totals.fat,
      pendingWhey,
      fullCatalog,
    ],
  );

  const portionChips = useMemo(
    () => getDeduplicatedPortionChips(activeTemplate),
    [activeTemplate],
  );

  const streaks = useMemo(
    () => computeActiveStreaks(days, targets.waterTarget, activeTodayISO, supplements),
    [days, targets.waterTarget, activeTodayISO, supplements],
  );

  const daysSinceLastWeighIn = useMemo(() => {
    if (!weightLogs || weightLogs.length === 0) return null;
    let latestISO = '';
    for (const log of weightLogs) {
      if (log.date && log.date <= activeTodayISO && log.date > latestISO) {
        latestISO = log.date;
      }
    }
    if (!latestISO) return null;
    const [ty, tm, td] = activeTodayISO.split('-').map(Number);
    const [ly, lm, ld] = latestISO.split('-').map(Number);
    if (!ty || !tm || !td || !ly || !lm || !ld) return null;
    const todayNoon = new Date(ty, tm - 1, td, 12, 0, 0).getTime();
    const lastNoon = new Date(ly, lm - 1, ld, 12, 0, 0).getTime();
    const diffDays = Math.floor((todayNoon - lastNoon) / 86400000);
    return diffDays >= 3 ? diffDays : null;
  }, [weightLogs, activeTodayISO]);

  const handleSelectCatalog = (id: string) => {
    setActiveAiFood(null);
    setSelectedCatalogId(id);
    const found = fullCatalog.find((i) => i.id === id);
    if (found) {
      setQuantity(String(found.unit === 'un' ? found.quick[0] || 1 : found.quick[1] || 100));
    }
  };

  const applyCatalogFilterMatch = (cat: FoodCategoryFilter, rawSearch: string) => {
    const q = normalizeSearchText(rawSearch);
    const matches = fullCatalog.filter((item) => {
      if (cat === 'salvos' && !customIdsSet.has(item.id)) return false;
      if (cat !== 'todos' && cat !== 'salvos' && getFoodCatalogCategory(item) !== cat) return false;
      if (q && !normalizeSearchText(item.name).includes(q)) return false;
      return true;
    });
    let firstMatch = matches[0];
    if (matches.length > 1 && recentFoodRankMap.size > 0) {
      const recentMatch = matches
        .map((item) => ({ item, rank: getCatalogItemRecentRank(item) }))
        .filter((entry): entry is { item: FoodCatalogItem; rank: number } => entry.rank !== undefined)
        .sort((a, b) => a.rank - b.rank)[0]?.item;
      if (recentMatch) firstMatch = recentMatch;
    }
    if (firstMatch) {
      setSelectedCatalogId(firstMatch.id);
      setQuantity(String(firstMatch.unit === 'un' ? firstMatch.quick[0] || 1 : firstMatch.quick[1] || 100));
    }
  };

  const handleSearchFilterChange = (val: string) => {
    setActiveAiFood(null);
    setSearchFilter(val);
    applyCatalogFilterMatch(categoryFilter, val);
  };

  const handleCategoryFilterChange = (cat: FoodCategoryFilter) => {
    setActiveAiFood(null);
    setCategoryFilter(cat);
    applyCatalogFilterMatch(cat, searchFilter);
  };

  const scrollToFoodLogger = () => {
    setLoggerHighlighted(true);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setLoggerHighlighted(false);
    }, 1800);

    window.setTimeout(() => {
      const el = foodLoggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const absoluteTop = rect.top + window.scrollY;
      const headerOffset = 68;
      const bottomBarOffset = window.innerWidth < 768 ? 72 : 20;
      const availableHeight = window.innerHeight - headerOffset - bottomBarOffset;
      const targetY =
        rect.height >= availableHeight
          ? absoluteTop - headerOffset
          : absoluteTop - headerOffset - Math.max(0, (availableHeight - rect.height) / 2);
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
    }, 90);
  };

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingFoodSelection) return;
    setLoggerMode('catalog');
    setActiveAiFood(null);
    setCategoryFilter('todos');
    setSearchFilter('');
    setSelectedCatalogId(pendingFoodSelection.foodId);
    setQuantity(String(pendingFoodSelection.qty));
    scrollToFoodLogger();
    const clearTimer = window.setTimeout(() => {
      onPendingFoodSelectionConsumed?.();
    }, 120);
    return () => window.clearTimeout(clearTimer);
  }, [pendingFoodSelection, onPendingFoodSelectionConsumed]);

  const handleSelectMode = (mode: 'catalog' | 'smart' | 'online' | 'manual') => {
    setLoggerMode(mode);
    if (mode !== 'online') {
      setActiveAiFood(null);
    }
    if (mode === 'manual') {
      setQuantity(customUnitType === 'un' ? '1' : '100');
    }
  };

  const handleSmartPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressMealImageFile(file);
      setSmartImage(compressed);
      setSmartStatus(null);
    } catch {
      setSmartStatus({
        message: 'Não foi possível ler essa foto. Tente outra imagem JPG ou PNG.',
        type: 'error',
      });
    }
  };

  const runSmartMealAnalysis = async (clarificationAnswer?: string) => {
    setSmartAnalyzing(true);
    setSwappingItemId(null);
    setSwapSearch('');
    setSmartStatus({
      message: smartImage
        ? 'Analisando foto e calibrando macros pela tabela TACO...'
        : 'Interpretando refeição e calibrando pela tabela TACO...',
      type: 'info',
    });

    const outcome = await analyzeMealInput({
      text: smartMealText,
      imagePayload: smartImage
        ? { base64: smartImage.base64, mimeType: smartImage.mimeType }
        : null,
      mealHint: mealCategory,
      catalog: fullCatalog,
      clarificationAnswer,
    });

    setSmartAnalyzing(false);

    if (outcome.errorMessage || outcome.items.length === 0) {
      setSmartDetectedItems([]);
      setSmartClarifyingQuestion(null);
      setSmartStatus({
        message:
          outcome.errorMessage ||
          'Não foi possível identificar itens nessa refeição. Tente detalhar um pouco mais.',
        type: 'error',
      });
      return;
    }

    setSmartDetectedItems(outcome.items);
    setSmartClarifyingQuestion(outcome.clarifyingQuestion || null);
    if (clarificationAnswer) {
      setSmartClarificationReply('');
    }
    setSmartUserSwappedIds(new Set());
    setSmartStatus({
      message:
        outcome.summary ||
        `${outcome.items.length} ${outcome.items.length === 1 ? 'item identificado' : 'itens identificados'}. Confira quantidades, troque se precisar e salve!`,
      type: 'success',
    });
  };

  const handleAnalyzeSmartMeal = async () => {
    await runSmartMealAnalysis();
  };

  const handleRefineSmartMeal = async () => {
    const cleanReply = smartClarificationReply.trim();
    if (!cleanReply) return;
    await runSmartMealAnalysis(cleanReply);
  };

  const handleSwapSmartItemCatalog = (itemId: string, catalogItem: FoodCatalogItem) => {
    setSmartDetectedItems((prev) =>
      prev.map((x) =>
        x.id === itemId
          ? applyCatalogItemToAnalyzedItem(
              x,
              catalogItem,
              customIdsSet.has(catalogItem.id) ? 'custom' : 'taco',
            )
          : x,
      ),
    );
    setSmartUserSwappedIds((prev) => {
      const next = new Set(prev);
      next.add(itemId);
      return next;
    });
    setSwappingItemId(null);
    setSwapSearch('');
  };

  const handleAddSmartItems = () => {
    const chosen = smartDetectedItems.filter((item) => item.selected && item.quantity > 0);
    if (chosen.length === 0) return;
    const validTime = /^\d{2}:\d{2}$/.test(foodTime.trim()) ? foodTime.trim() : getCurrentTimeHHMM();

    for (const item of chosen) {
      const wasRenamed =
        normalizeSearchText(item.name) !== normalizeSearchText(item.originalAiName);
      const wasSwapped = smartUserSwappedIds.has(item.id);
      if (wasRenamed || wasSwapped) {
        saveLearnedMealCorrection(item.originalAiName, item);
      }
    }

    const toAdd: LoggedFoodItem[] = chosen.map((item, idx) => ({
      id: `food_smart_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      meal: mealCategory,
      name: item.name.trim() || item.originalAiName,
      quantity: item.quantity,
      unit: item.unit,
      calories: Math.round(item.calories),
      protein: Math.round(item.protein * 10) / 10,
      carbs: Math.round(item.carbs * 10) / 10,
      fat: Math.round(item.fat * 10) / 10,
      time: validTime,
    }));

    onAddMultipleFoods(toAdd);
    setSmartDetectedItems([]);
    setSmartClarifyingQuestion(null);
    setSmartClarificationReply('');
    setSwappingItemId(null);
    setSwapSearch('');
    setSmartUserSwappedIds(new Set());
    setSmartMealText('');
    setSmartImage(null);
    setFoodTime(getCurrentTimeHHMM());
    setSmartStatus({
      message: `${toAdd.length} ${toAdd.length === 1 ? 'item adicionado' : 'itens adicionados'} em ${mealCategory}!`,
      type: 'success',
    });
  };

  const handleAiSearch = async () => {
    const query = aiQuery.trim();
    if (!query) {
      setAiStatus({
        message: 'Digite um alimento ou receita (ex: torta de frango, cuscuz, strogonoff) para pesquisar.',
        type: 'error',
      });
      return;
    }

    setLoggerMode('online');
    setAiSearching(true);
    setAiStatus({
      message: `Pesquisando "${query}" na internet e calculando a média...`,
      type: 'info',
    });

    const result = await searchFoodWithAI(query);
    if (result.statusType === 'success') {
      const savedId = onSaveSearchedFood(result.item);
      setActiveAiFood(null);
      setSearchFilter('');
      setCategoryFilter('todos');
      setSelectedCatalogId(savedId);
    } else {
      setActiveAiFood(result.item);
    }
    setQuantity(String(result.defaultQuantity));
    setAiStatus({ message: result.statusMessage, type: result.statusType });
    setAiSearching(false);
  };

  useEffect(() => {
    if (!pendingShortcutAction) return;
    if (pendingShortcutAction.type === 'workout') {
      setWorkoutModalOpen(true);
    }
    const timer = window.setTimeout(() => {
      onPendingShortcutConsumed?.();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [pendingShortcutAction, onPendingShortcutConsumed]);

  const handleAddFoodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!numericQty || numericQty <= 0) return;
    const validTime = /^\d{2}:\d{2}$/.test(foodTime.trim()) ? foodTime.trim() : getCurrentTimeHHMM();

    onAddFood({
      id: `food_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      meal: mealCategory,
      name: activeTemplate.name,
      quantity: numericQty,
      unit: activeTemplate.unit,
      calories: previewKcal,
      protein: previewProt,
      carbs: previewCarb,
      fat: previewFat,
      time: validTime,
    });

    setFoodTime(getCurrentTimeHHMM());

    if (activeAiFood) {
      setActiveAiFood(null);
      setAiQuery('');
      setAiStatus(null);
    }
  };

  const handleQuickAddRecentFood = (recent: RecentFoodShortcut) => {
    const validTime = /^\d{2}:\d{2}$/.test(foodTime.trim())
      ? foodTime.trim()
      : getCurrentTimeHHMM();

    onAddFood({
      id: `food_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      meal: targetMealForQuickAdd,
      name: recent.name,
      quantity: recent.quantity,
      unit: recent.unit,
      calories: recent.calories,
      protein: recent.protein,
      carbs: recent.carbs,
      fat: recent.fat,
      time: validTime,
    });

    setFoodTime(getCurrentTimeHHMM());
  };

  const handleCustomWaterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(customWater);
    if (val > 0) {
      onAddWater(val);
      setCustomWater('');
    }
  };

  const qtyUnitLabel =
    activeTemplate.unit === 'un'
      ? '3. Quantidade (unidades)'
      : activeTemplate.unit === 'ml'
        ? '3. Quantidade (ml)'
        : '3. Quantidade (gramas)';

  return (
    <section className="space-y-5 sm:space-y-6">
      {/* Indicador discreto de modo offline (sem pânico, salvando localmente) */}
      {isOffline && (
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl px-3.5 py-2 flex items-center gap-2 text-xs text-slate-300">
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate font-medium">Sem conexão · salvando no aparelho</span>
        </div>
      )}

      {/* Indicador discreto e não bloqueante de sincronização na nuvem */}
      {!isOffline && (cloudConnected || cloudSyncStatus === 'error' || cloudHydrating) && (
        <div
          className={`rounded-2xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs ${
            cloudSyncStatus === 'error'
              ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
              : 'bg-slate-900/90 border-slate-800 text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {cloudSyncStatus === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : cloudHydrating || cloudSyncStatus === 'connecting' || cloudSyncStatus === 'syncing' ? (
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
            ) : (
              <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            )}
            <span className="truncate font-medium">
              {cloudHydrating || cloudSyncStatus === 'connecting'
                ? 'Carregando dados salvos da sua conta Google…'
                : cloudSyncStatus === 'syncing'
                  ? 'Sincronizando alterações na nuvem…'
                  : cloudSyncStatus === 'error'
                    ? cloudSyncError || 'Sincronização pendente — seus dados locais estão protegidos.'
                    : cloudLastSyncedLabel
                      ? `Sincronizado na nuvem · ${cloudLastSyncedLabel}`
                      : 'Sincronizado na nuvem'}
            </span>
          </div>
          {cloudSyncStatus === 'error' && onForceCloudSync && (
            <button
              type="button"
              onClick={onForceCloudSync}
              className="inline-flex items-center gap-1.5 font-bold text-amber-200 hover:text-white bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 px-3 min-h-[36px] rounded-xl transition shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Tentar de novo</span>
            </button>
          )}
        </div>
      )}

      {/* Faixa compacta de sequência em 1 linha + botão de treino */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl px-3.5 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs min-w-0">
          <div className="flex items-center gap-2 font-bold text-white tabular-nums">
            <Flame
              className={`w-4 h-4 shrink-0 ${
                streaks.mealCurrentStreak > 0 ? 'text-orange-400' : 'text-slate-500'
              }`}
            />
            <span>
              {streaks.mealCurrentStreak > 0
                ? `${streaks.mealCurrentStreak} ${streaks.mealCurrentStreak === 1 ? 'dia seguido' : 'dias seguidos'}`
                : 'Comece sua sequência hoje'}
            </span>
            {streaks.mealBestStreak >= 2 && (
              <span className="text-slate-400 font-semibold">· Recorde {streaks.mealBestStreak}d</span>
            )}
          </div>
          <span className="text-slate-700 hidden sm:inline" aria-hidden="true">•</span>
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold tabular-nums">
            <Droplets className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              Água: <strong className="text-sky-300">{streaks.waterCurrentStreak}d</strong>
            </span>
          </div>
        </div>

        <div className="shrink-0">
          <WorkoutSummaryQuickButton
            workoutsCount={dayWorkouts.length}
            burnedKcal={burnedKcal}
            onClick={() => setWorkoutModalOpen(true)}
          />
        </div>
      </div>

      {/* Lembrete discreto de pesagem esquecida (>= 3 dias) */}
      {!cloudHydrating &&
        daysSinceLastWeighIn !== null &&
        dismissedWeighInDate !== activeTodayISO && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => onGoToWeighIn?.()}
              className="flex items-center gap-2 min-w-0 text-left text-slate-300 hover:text-white transition"
            >
              <Scale className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate tabular-nums">
                Última pesagem há <strong className="text-white">{daysSinceLastWeighIn} dias</strong>{' '}
                <span className="text-emerald-400 font-bold">· Registrar</span>
              </span>
            </button>
            <button
              type="button"
              onClick={handleDismissWeighInChip}
              aria-label="Dispensar lembrete de pesagem hoje"
              className="text-slate-400 hover:text-white min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg transition shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {nativeUpdateNotice && (
        <div className="bg-slate-900/90 border border-emerald-500/35 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-200 font-medium truncate tabular-nums">
            Nova versão <strong className="text-emerald-300">v{nativeUpdateNotice.version}</strong> disponível
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={nativeUpdateNotice.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                onFeedback?.(
                  'Download do APK Iniciado',
                  'Baixando a atualização (NutriFlow-Android.apk).',
                  'download',
                )
              }
              className="text-[11px] font-extrabold text-emerald-300 hover:text-emerald-200 bg-emerald-500/15 border border-emerald-500/35 px-2.5 min-h-[34px] inline-flex items-center rounded-lg transition whitespace-nowrap"
            >
              Atualizar
            </a>
            <button
              type="button"
              onClick={handleDismissNativeUpdateNotice}
              aria-label="Dispensar aviso de atualização"
              className="text-slate-400 hover:text-white min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 flex flex-col justify-between min-w-0">
          <div>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Flame className="w-5 h-5 text-orange-400" />
                  <span>Balanço Calórico Diário</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {targets.goalCfg.label} · {targets.isManualMacros ? 'Metas manuais ativas' : 'Meta automática'}
                </p>
              </div>
              {burnedKcal > 0 && (
                <button
                  type="button"
                  onClick={() => setWorkoutModalOpen(true)}
                  className="text-xs font-bold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 px-3 min-h-[36px] rounded-xl transition tabular-nums"
                >
                  {workoutCalorieCredit ? `+${burnedKcal} kcal treino ativo` : `Treino: -${burnedKcal} kcal`}
                </button>
              )}
            </div>

            {cloudHydrating ? (
              <div className="space-y-4 my-4 animate-pulse" aria-label="Carregando totais do dia">
                <div className="h-24 bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-center gap-2">
                  <div className="h-3 w-28 bg-slate-800 rounded" />
                  <div className="h-8 w-40 bg-slate-800 rounded" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-16 bg-slate-950/70 border border-slate-800 rounded-2xl" />
                  <div className="h-16 bg-slate-950/70 border border-slate-800 rounded-2xl" />
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-3 my-4">
                  <div
                    className={`rounded-2xl p-4 sm:p-5 border space-y-3 ${
                      calDiff >= 0
                        ? 'bg-slate-950/85 border-emerald-500/35'
                        : 'bg-amber-500/10 border-amber-500/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-300 block">
                          {isSelectedToday
                            ? calDiff >= 0
                              ? 'Restantes hoje'
                              : 'Excedente hoje'
                            : calDiff >= 0
                              ? `Restantes em ${selectedShortDateBR}`
                              : `Excedente em ${selectedShortDateBR}`}
                        </span>
                        <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
                          <span
                            className={`text-3xl sm:text-4xl font-black tracking-tight ${
                              calDiff >= 0 ? 'text-white' : 'text-amber-300'
                            }`}
                          >
                            {Math.abs(calDiff)}
                          </span>
                          <span className="text-sm font-bold text-slate-400">kcal</span>
                        </div>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <span className="text-xs font-bold text-emerald-400 block">{calPct}% da meta</span>
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {burnedKcal > 0 && workoutCalorieCredit
                            ? `${targets.targetCalories} + ${burnedKcal} treino`
                            : 'Meta diária'}
                        </span>
                      </div>
                    </div>

                    {proteinHeroState && (
                      <div
                        data-testid="protein-hero-badge"
                        className={`rounded-xl px-3.5 py-2.5 border flex flex-col gap-1 ${
                          proteinHeroState.achieved
                            ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                            : 'bg-fuchsia-500/12 border-fuchsia-400/35 text-fuchsia-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <span
                            className={`text-[13px] sm:text-sm font-bold leading-snug tabular-nums ${
                              proteinHeroState.achieved ? 'text-emerald-300' : 'text-fuchsia-300'
                            }`}
                          >
                            {proteinHeroState.primaryText}
                          </span>
                          <span className="text-xs font-semibold text-slate-300 tabular-nums whitespace-nowrap">
                            {proteinHeroState.subText}
                          </span>
                        </div>
                        {proteinHeroState.wheyPendingLine && (
                          <p
                            data-testid="protein-hero-whey-hint"
                            className="text-[11px] sm:text-xs font-medium text-fuchsia-200/85 leading-snug tabular-nums"
                          >
                            {proteinHeroState.wheyPendingLine}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                    <div className="bg-emerald-500/10 rounded-2xl p-3 border border-emerald-500/25 flex flex-wrap items-baseline justify-between gap-1 min-w-0">
                      <span className="text-xs text-emerald-300 font-semibold">Consumidas</span>
                      <span className="text-base sm:text-lg font-extrabold text-emerald-300 tabular-nums whitespace-nowrap">
                        {totals.kcal} <span className="text-xs font-semibold">kcal</span>
                      </span>
                    </div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-baseline justify-between gap-1 min-w-0">
                      <span className="text-xs text-slate-400 font-semibold">Meta</span>
                      <span className="text-base sm:text-lg font-extrabold text-white tabular-nums whitespace-nowrap">
                        {effectiveCalorieTarget} <span className="text-xs font-semibold text-slate-400">kcal</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-400">Progresso calórico</span>
                    <span className="text-emerald-400 tabular-nums">{calPct}%</span>
                  </div>
                  <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${calPct}%` }}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mt-5 pt-5 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-slate-200">Macros Consumidos / Meta</span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                TMB {targets.tmb} · GET {targets.tdee} kcal
              </span>
            </div>

            {cloudHydrating ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 animate-pulse">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="h-20 bg-slate-950/75 border border-slate-800 rounded-2xl" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    label: 'Proteínas',
                    val: totals.prot,
                    target: targets.proteinGrams,
                    wrapCls: 'bg-slate-950/75 border-slate-800',
                    valTextCls: 'text-fuchsia-300',
                    barCls: 'bg-fuchsia-400',
                    isProtein: true,
                  },
                  {
                    label: 'Carboidratos',
                    val: totals.carb,
                    target: targets.carbGrams,
                    wrapCls: 'bg-slate-950/75 border-slate-800',
                    valTextCls: 'text-amber-400',
                    barCls: 'bg-amber-400',
                    isProtein: false,
                  },
                  {
                    label: 'Gorduras',
                    val: totals.fat,
                    target: targets.fatGrams,
                    wrapCls: 'bg-slate-950/75 border-slate-800',
                    valTextCls: 'text-teal-400',
                    barCls: 'bg-teal-400',
                    isProtein: false,
                  },
                ].map((m) => {
                  const safeTarget = Math.max(1, m.target);
                  const pct = Math.min(100, Math.round((m.val / safeTarget) * 100));
                  const diff = Math.round((m.target - m.val) * 10) / 10;
                  const statusText = m.isProtein
                    ? diff > 0
                      ? `Faltam ${formatProteinGramsBR(diff)} g`
                      : diff === 0
                        ? 'Meta atingida ✓'
                        : `+${formatProteinGramsBR(Math.abs(diff))} g acima`
                    : diff > 0
                      ? `Faltam ${diff}g`
                      : diff === 0
                        ? 'Meta atingida!'
                        : `+${Math.abs(diff)}g acima`;
                  const statusCls = m.isProtein
                    ? diff > 0
                      ? 'text-fuchsia-300/90'
                      : 'text-emerald-300'
                    : 'text-slate-400';
                  return (
                    <div key={m.label} className={`border p-3 rounded-2xl space-y-1.5 ${m.wrapCls}`}>
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-medium text-slate-300">{m.label}</p>
                        <span className="text-[11px] font-bold text-slate-400 tabular-nums">{pct}%</span>
                      </div>
                      <p className="text-sm font-bold text-white tabular-nums truncate">
                        <span className={m.valTextCls}>{m.val}</span>/{m.target}g
                      </p>
                      <div className="w-full h-1.5 bg-slate-950/80 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${m.barCls}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className={`text-[11px] tabular-nums ${statusCls}`}>{statusText}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {simpleSuggestions.length > 0 && !cloudHydrating && (
              <div className="mt-3 bg-slate-950/75 border border-slate-800 rounded-2xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSimpleSuggestions((v) => !v)}
                    aria-expanded={showSimpleSuggestions}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 min-h-[44px] rounded-lg transition text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span>{showSimpleSuggestions ? 'Ocultar sugestões' : 'Ver sugestões em comida simples'}</span>
                    {showSimpleSuggestions ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSmartSuggestionsOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-extrabold bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 px-3 min-h-[44px] rounded-xl transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Completar meta
                  </button>
                </div>
                {showSimpleSuggestions && (
                  <div
                    data-testid="inline-simple-suggestions"
                    className="space-y-1.5 pt-2 border-t border-slate-800/80"
                  >
                    {simpleSuggestions.map((line, i) => (
                      <p key={i} className="text-xs text-slate-300 leading-snug tabular-nums">
                        • {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-5 sm:gap-6 min-w-0">
          <div className="bg-slate-900 border border-slate-800 text-white rounded-3xl p-4 sm:p-6 flex flex-col justify-between min-w-0">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold flex items-center gap-2 min-w-0">
                  <Droplets className="w-5 h-5 text-sky-400 shrink-0" />
                  <span>Hidratação Diária</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setWaterReminderOpen(true)}
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 min-h-[40px] rounded-xl border transition whitespace-nowrap shrink-0 ${
                    reminder.enabled
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {reminder.enabled ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5 text-sky-400" />}
                  <span>{reminder.enabled ? `Ativo · ${reminder.intervalMinutes}m` : 'Lembretes'}</span>
                </button>
              </div>

              {cloudHydrating ? (
                <div className="my-4 space-y-2 animate-pulse">
                  <div className="h-9 w-36 bg-slate-800 rounded-lg" />
                  <div className="h-3 w-48 bg-slate-800 rounded" />
                </div>
              ) : (
                <div className="my-4 flex flex-wrap items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5 tabular-nums flex-wrap">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                        {water}
                      </span>
                      <span className="text-sky-400 text-sm font-semibold whitespace-nowrap">/ {targets.waterTarget} ml</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 tabular-nums">
                      {water === 0
                        ? `Estimativa pelas garrafas · referência ${targets.waterTarget} ml`
                        : `Total estimado hoje (~${estimatedBottlesLabel} ${estimatedBottlesCount === 1 ? 'garrafa' : 'garrafas'}) · ${waterPct}% da referência`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {lastWaterAddedMl > 0 && water > 0 && onUndoLastWater && (
                      <button
                        type="button"
                        onClick={onUndoLastWater}
                        title={`Desfazer último (+${lastWaterAddedMl} ml)`}
                        aria-label={`Desfazer último acréscimo de ${lastWaterAddedMl} ml`}
                        className="min-h-[44px] px-2.5 inline-flex items-center gap-1 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-xl transition text-xs font-bold text-sky-300"
                      >
                        <Undo2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="tabular-nums">Desfazer</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onResetWater}
                      disabled={water === 0}
                      title="Zerar água de hoje"
                      aria-label="Zerar água de hoje"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 rounded-xl transition text-slate-400 hover:text-slate-200"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="mb-4">
                <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                  <div
                    className="h-full bg-sky-400 rounded-full transition-all duration-300"
                    style={{ width: `${cloudHydrating ? 0 : waterPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onAddWater(bottleSizeMl)}
                className="w-full min-h-[48px] mb-3 px-4 py-2.5 rounded-2xl bg-sky-400 hover:bg-sky-300 active:scale-[0.99] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm shadow-sky-500/20 transition"
              >
                <Droplets className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">+1 garrafa ({bottleSizeMl} ml)</span>
              </button>

              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-400">Outros atalhos</span>
                <button
                  type="button"
                  onClick={() => setWaterPresetsOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:text-sky-300 px-2.5 min-h-[36px] rounded-lg hover:bg-sky-500/10 transition"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" /> Ajustar copos
                </button>
              </div>
              {secondaryWaterPresets.length > 0 && (
                <div
                  className={`grid gap-2 mb-3 ${
                    secondaryWaterPresets.length === 1
                      ? 'grid-cols-1'
                      : secondaryWaterPresets.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                  }`}
                >
                  {secondaryWaterPresets.map((btn, idx) => (
                    <button
                      key={`${btn.label}-${idx}`}
                      type="button"
                      onClick={() => onAddWater(btn.ml)}
                      className="bg-slate-950/80 hover:bg-sky-500/15 active:scale-95 border border-sky-500/25 rounded-2xl py-2 px-2 min-h-[44px] flex flex-col items-center justify-center transition"
                    >
                      <span className="text-xs font-bold text-white tabular-nums">+{btn.ml} ml</span>
                      <span className="text-[11px] text-sky-400 truncate max-w-full">{btn.label}</span>
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleCustomWaterSubmit} className="flex gap-2">
                <input
                  type="number"
                  min={10}
                  max={3000}
                  aria-label="Quantidade personalizada de água em ml"
                  placeholder="Outro valor (ml)..."
                  value={customWater}
                  onChange={(e) => setCustomWater(e.target.value)}
                  className="w-full bg-slate-950 placeholder-slate-500 text-white text-xs rounded-xl px-3 py-2 min-h-[44px] border border-slate-800 focus:outline-none focus:border-sky-400 tabular-nums"
                />
                <button
                  type="submit"
                  className="bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-bold text-xs px-4 py-2 min-h-[44px] rounded-xl transition shrink-0 whitespace-nowrap"
                >
                  Adicionar
                </button>
              </form>
            </div>
          </div>

          {/* Checklist Diário de Suplementos e Vitaminas */}
          {(() => {
            const takenSet = new Set(dayData.takenSupplements || []);
            const checklistEntries = expandSupplementChecklist(supplements);
            const takenCount = checklistEntries.filter((entry) => takenSet.has(entry.doseId)).length;
            const nextPendingWhey = checklistEntries.find(
              (entry) => entry.isWhey && !takenSet.has(entry.doseId),
            );
            const nextPendingCreatine = checklistEntries.find(
              (entry) =>
                !entry.isWhey &&
                isCreatineSupplementName(entry.name) &&
                !takenSet.has(entry.doseId),
            );
            const canQuickMarkWheyAndCreatine = Boolean(nextPendingWhey && nextPendingCreatine);
            return (
              <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-3 flex-1 flex flex-col justify-between min-w-0">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-white flex items-center gap-2">
                        <Pill className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Suplementos & Vitaminas</span>
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {checklistEntries.length === 0
                          ? 'Creatina, whey ou vitaminas diárias'
                          : `${takenCount} de ${checklistEntries.length} tomados em ${formatDateBR(selectedDate)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSupplementsModalOpen(true)}
                      className="text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3 min-h-[44px] rounded-xl transition whitespace-nowrap shrink-0"
                    >
                      {supplements.length === 0 ? 'Configurar' : 'Gerenciar'}
                    </button>
                  </div>

                  {canQuickMarkWheyAndCreatine && nextPendingWhey && nextPendingCreatine && (
                    <button
                      type="button"
                      aria-label="Marcar próxima dose de whey e creatina como tomadas"
                      onClick={() =>
                        onMarkSupplementsCombo([nextPendingWhey.doseId, nextPendingCreatine.doseId])
                      }
                      className="mt-3 w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 min-h-[46px] rounded-2xl border border-emerald-500/35 bg-emerald-500/12 hover:bg-emerald-500/20 active:scale-[0.99] text-left transition"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Check className="w-4 h-4 text-emerald-300 shrink-0 stroke-[2.5]" />
                        <span className="text-xs font-extrabold text-emerald-200">
                          Tomei whey + creatina
                        </span>
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-300/90 shrink-0 tabular-nums">
                        {nextPendingWhey.doseNumber ? `Dose ${nextPendingWhey.doseNumber}` : '1 dose'} + creatina
                      </span>
                    </button>
                  )}

                  {checklistEntries.length > 0 && (
                    <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-0.5">
                      {checklistEntries.map((entry) => {
                        const taken = takenSet.has(entry.doseId);
                        const takenTime = supplementTakenTimes[entry.doseId];
                        return (
                          <button
                            key={entry.doseId}
                            type="button"
                            aria-pressed={taken}
                            aria-label={`${taken ? 'Desmarcar' : 'Marcar'} ${entry.displayName}`}
                            onClick={() => onToggleSupplementTaken(entry.doseId)}
                            className={`w-full flex items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-3.5 py-2.5 min-h-[50px] rounded-2xl border text-left transition ${
                              taken
                                ? 'bg-emerald-500/20 border-emerald-400/60 shadow-sm shadow-emerald-500/10'
                                : 'bg-slate-950/80 border-slate-700/80 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition ${
                                  taken
                                    ? 'bg-emerald-500 border-emerald-300 text-white'
                                    : 'bg-slate-900 border-slate-600 text-transparent'
                                }`}
                              >
                                <Check className="w-4 h-4 stroke-[2.75]" />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-extrabold truncate ${
                                    taken ? 'text-white' : 'text-slate-100'
                                  }`}
                                >
                                  {entry.displayName}
                                </p>
                                <p className="text-[11px] text-slate-300 truncate tabular-nums">
                                  {entry.dose}{!entry.isWhey && entry.timeHint ? ` · ${entry.timeHint}` : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg border shrink-0 tabular-nums ${
                                taken
                                  ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              {taken ? (takenTime ? `Tomado · ${takenTime}` : 'Tomado') : 'Marcar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div
          ref={foodLoggerRef}
          className={`lg:col-span-5 bg-slate-900 rounded-3xl p-4 sm:p-6 border transition-all duration-300 scroll-mt-20 min-w-0 ${
            loggerHighlighted
              ? 'border-emerald-400/70 ring-2 ring-emerald-500/35'
              : 'border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>Registrar Alimento</span>
            </h3>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {formatDateBR(selectedDate)}
            </span>
          </div>

          {recentFoodShortcuts.length > 0 && (
            <div className="mb-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mb-2">
                <span className="text-[11px] font-bold text-slate-400">
                  Recentes — toque para adicionar
                </span>
                <span className="text-[11px] font-semibold text-emerald-300/85 truncate max-w-full">
                  → {targetMealForQuickAdd}
                </span>
              </div>
              <div className="flex items-stretch gap-2 overflow-x-auto pb-1 min-w-0 max-w-full">
                {recentFoodShortcuts.map((recent) => {
                  const formattedQty = Number.isInteger(recent.quantity)
                    ? String(recent.quantity)
                    : String(recent.quantity).replace('.', ',');
                  const portionLabel =
                    recent.unit === 'un' ? `${formattedQty} un.` : `${formattedQty} ${recent.unit}`;
                  const mealPrep =
                    targetMealForQuickAdd === 'Lanches'
                      ? `aos ${targetMealForQuickAdd}`
                      : `ao ${targetMealForQuickAdd}`;
                  return (
                    <button
                      key={recent.key}
                      type="button"
                      aria-label={`Adicionar ${recent.name}, ${portionLabel}, ${recent.calories} kcal, ${mealPrep}`}
                      onClick={() => handleQuickAddRecentFood(recent)}
                      className="shrink-0 max-w-[180px] min-w-[128px] min-h-[48px] px-3 py-2 rounded-2xl bg-slate-950/90 hover:bg-emerald-500/12 active:scale-[0.98] border border-slate-800 hover:border-emerald-500/40 text-left flex flex-col justify-center transition"
                    >
                      <span className="block w-full text-xs font-bold text-slate-100 truncate">
                        {recent.name}
                      </span>
                      <span className="block w-full text-[11px] font-semibold text-emerald-300/90 truncate tabular-nums mt-0.5">
                        {portionLabel} · {recent.calories} kcal
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={handleAddFoodSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8 min-w-0">
                <label className="block text-xs font-semibold text-slate-300 mb-1">1. Qual refeição?</label>
                <ThemedSelect
                  title="Qual refeição?"
                  ariaLabel="Qual refeição?"
                  value={mealCategory}
                  onChange={(val) => {
                    mealManuallyEditedRef.current = true;
                    setMealCategory(val as MealCategory);
                  }}
                  options={MEAL_CATEGORIES.map((m) => ({
                    value: m.value,
                    label: m.label,
                  }))}
                />
              </div>
              <div className="sm:col-span-4 min-w-0">
                <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Horário</span>
                </label>
                <input
                  type="time"
                  aria-label="Horário da refeição"
                  value={foodTime}
                  onChange={(e) => setFoodTime(e.target.value)}
                  className="w-full min-w-0 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-300">2. Escolha como buscar</label>
              </div>

              {/* Seletor enxuto de modo para reduzir rolagem */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                {[
                  { id: 'catalog' as const, label: 'Catálogo' },
                  { id: 'smart' as const, label: 'Texto / Foto' },
                  { id: 'online' as const, label: 'Busca Online' },
                  { id: 'manual' as const, label: 'Manual' },
                ].map((tab) => {
                  const active = loggerMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectMode(tab.id)}
                      className={`py-2 px-2 min-h-[42px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                        active
                          ? 'bg-emerald-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {loggerMode === 'smart' && (
                <div className="bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> IA de Refeição (Foto ou Texto)
                    </span>
                    <span className="text-[11px] text-slate-400">Calibrada TACO</span>
                  </div>

                  <textarea
                    rows={3}
                    value={smartMealText}
                    onChange={(e) => setSmartMealText(e.target.value)}
                    placeholder='Ex: "2 ovos mexidos, 1 pão francês com requeijão e 150 ml de café com leite"'
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none resize-none"
                  />

                  <input
                    ref={smartPhotoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={handleSmartPhotoSelect}
                    className="hidden"
                  />

                  {smartImage && (
                    <div className="flex items-center justify-between gap-3 bg-slate-900 border border-slate-700 rounded-xl p-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={smartImage.previewDataUrl}
                          alt="Prévia da refeição"
                          className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-700"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">Foto pronta para análise</p>
                          <p className="text-[11px] text-slate-400">
                            Referência visual pelo prato + tabela TACO
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSmartImage(null)}
                        aria-label="Remover foto"
                        className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={smartAnalyzing}
                      onClick={() => smartPhotoInputRef.current?.click()}
                      className="flex-1 min-w-[130px] bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-bold text-xs px-3 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4 shrink-0" />
                      <span>{smartImage ? 'Trocar Foto' : 'Foto da Refeição'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={smartAnalyzing}
                      onClick={handleAnalyzeSmartMeal}
                      className="flex-1 min-w-[145px] bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-xs px-3.5 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{smartAnalyzing ? 'Analisando...' : 'Analisar Refeição'}</span>
                    </button>
                  </div>

                  {smartStatus && (
                    <div
                      className={`text-[11px] rounded-xl px-3 py-2 border leading-relaxed ${
                        smartStatus.type === 'success'
                          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                          : smartStatus.type === 'error'
                            ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                            : 'bg-sky-950/60 border-sky-500/40 text-sky-200'
                      }`}
                    >
                      {smartStatus.message}
                    </div>
                  )}

                  {smartClarifyingQuestion && (
                    <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 space-y-2">
                      <p className="text-[11px] font-bold text-amber-300 leading-snug">
                        Dúvida rápida da IA: <span className="text-amber-100 font-semibold">{smartClarifyingQuestion}</span>
                      </p>
                      <div className="flex flex-wrap sm:flex-nowrap gap-2">
                        <input
                          type="text"
                          value={smartClarificationReply}
                          onChange={(e) => setSmartClarificationReply(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleRefineSmartMeal();
                            }
                          }}
                          placeholder="Responda aqui (ex: cerca de 120g de frango grelhado)..."
                          className="flex-1 bg-slate-900 border border-amber-500/30 rounded-lg px-2.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:ring-1 focus:ring-amber-400"
                        />
                        <button
                          type="button"
                          disabled={smartAnalyzing || !smartClarificationReply.trim()}
                          onClick={handleRefineSmartMeal}
                          className="bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs px-3 py-2 rounded-lg transition whitespace-nowrap"
                        >
                          Refinar Análise
                        </button>
                      </div>
                    </div>
                  )}

                  {smartDetectedItems.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[11px] font-bold text-slate-300 block">
                        Confira e edite nome, quantidade ou base TACO antes de salvar:
                      </span>
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
                        {smartDetectedItems.map((det) => {
                          const confLabel =
                            det.confidence === 'high'
                              ? 'Alta'
                              : det.confidence === 'low'
                                ? 'Baixa'
                                : 'Média';
                          const confCls =
                            det.confidence === 'high'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              : det.confidence === 'low'
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/35';
                          const srcLabel =
                            det.macroSource === 'learned'
                              ? 'Aprendido'
                              : det.macroSource === 'custom'
                                ? 'Seu catálogo'
                                : det.macroSource === 'taco'
                                  ? 'TACO'
                                  : 'Estimativa IA';
                          const isSwapping = swappingItemId === det.id;
                          const swapFilterNorm = normalizeSearchText(swapSearch || det.name);
                          const swapCandidates = isSwapping
                            ? fullCatalog
                                .filter((c) => {
                                  if (!swapFilterNorm) return true;
                                  const candNorm = normalizeSearchText(c.name);
                                  if (candNorm.includes(swapFilterNorm)) return true;
                                  const firstToken = swapFilterNorm.split(/\s+/)[0];
                                  return firstToken && firstToken.length >= 3 && candNorm.includes(firstToken);
                                })
                                .slice(0, 6)
                            : [];

                          return (
                            <div
                              key={det.id}
                              className={`rounded-xl px-3 py-2.5 border transition space-y-2 ${
                                det.selected
                                  ? 'bg-slate-900 border-emerald-500/35'
                                  : 'bg-slate-900/40 border-slate-800 opacity-60'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <button
                                  type="button"
                                  aria-label={`Selecionar ${det.name}`}
                                  onClick={() =>
                                    setSmartDetectedItems((prev) =>
                                      prev.map((x) =>
                                        x.id === det.id ? { ...x, selected: !x.selected } : x,
                                      ),
                                    )
                                  }
                                  className={`mt-1 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    det.selected
                                      ? 'bg-emerald-500 border-emerald-400 text-white'
                                      : 'bg-slate-950 border-slate-700 text-transparent'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                </button>

                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <input
                                    type="text"
                                    aria-label="Editar nome do alimento"
                                    value={det.name}
                                    onChange={(e) =>
                                      setSmartDetectedItems((prev) =>
                                        prev.map((x) =>
                                          x.id === det.id ? { ...x, name: e.target.value } : x,
                                        ),
                                      )
                                    }
                                    className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-2 py-1 text-xs font-bold text-white outline-none"
                                  />

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${confCls}`}>
                                      Conf. {confLabel}
                                    </span>
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-slate-950 border-slate-700 text-slate-300">
                                      {srcLabel}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSwappingItemId(isSwapping ? null : det.id);
                                        setSwapSearch('');
                                      }}
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-sky-500/10 border-sky-500/30 text-sky-300 hover:bg-sky-500/20"
                                    >
                                      {isSwapping ? 'Fechar TACO' : 'Trocar TACO'}
                                    </button>
                                  </div>

                                  {det.portionNote && (
                                    <p className="text-[10px] text-slate-400 italic leading-snug">
                                      {det.portionNote}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        min={0.1}
                                        max={3000}
                                        step={det.unit === 'un' ? 0.5 : 5}
                                        aria-label={`Quantidade de ${det.name}`}
                                        value={det.quantity}
                                        onChange={(e) => {
                                          const nextQ = Number(e.target.value);
                                          if (!Number.isFinite(nextQ) || nextQ <= 0) return;
                                          setSmartDetectedItems((prev) =>
                                            prev.map((x) =>
                                              x.id === det.id
                                                ? recalculateAnalyzedItemQuantity(x, nextQ)
                                                : x,
                                            ),
                                          );
                                        }}
                                        className="w-16 bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-lg px-2 py-1 text-xs font-bold text-white tabular-nums outline-none"
                                      />
                                      <span className="text-[11px] font-semibold text-slate-400">
                                        {det.unit === 'un' ? 'un.' : det.unit}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-slate-300 font-semibold tabular-nums">
                                      <strong className="text-emerald-400">{det.calories} kcal</strong> · P:{' '}
                                      {det.protein}g · C: {det.carbs}g · G: {det.fat}g
                                    </span>
                                  </div>

                                  {isSwapping && (
                                    <div className="bg-slate-950 border border-sky-500/30 rounded-lg p-2 space-y-1.5 mt-1">
                                      <input
                                        type="text"
                                        value={swapSearch}
                                        onChange={(e) => setSwapSearch(e.target.value)}
                                        placeholder="Buscar alimento no catálogo TACO..."
                                        className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-white outline-none focus:border-sky-400"
                                      />
                                      <div className="space-y-1 max-h-32 overflow-y-auto">
                                        {swapCandidates.length === 0 ? (
                                          <p className="text-[10px] text-slate-500 px-1">
                                            Nenhum alimento encontrado para "{swapSearch}".
                                          </p>
                                        ) : (
                                          swapCandidates.map((cand) => (
                                            <button
                                              key={cand.id}
                                              type="button"
                                              onClick={() => handleSwapSmartItemCatalog(det.id, cand)}
                                              className="w-full text-left px-2 py-1.5 rounded bg-slate-900 hover:bg-sky-500/15 border border-slate-800 hover:border-sky-500/35 flex items-center justify-between gap-2 transition"
                                            >
                                              <span className="text-[11px] font-semibold text-white truncate">
                                                {cand.name}
                                              </span>
                                              <span className="text-[10px] text-emerald-400 font-bold shrink-0 tabular-nums">
                                                {cand.calPer100} kcal/{cand.unit === 'un' ? 'un' : `100${cand.unit}`}
                                              </span>
                                            </button>
                                          ))
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={handleAddSmartItems}
                        disabled={!smartDetectedItems.some((i) => i.selected)}
                        className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-extrabold text-xs py-3 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5"
                      >
                        <PlusCircle className="w-4 h-4" />
                        <span>
                          Adicionar {smartDetectedItems.filter((i) => i.selected).length} itens em{' '}
                          {mealCategory}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {loggerMode === 'catalog' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_FILTERS.map((cat) => {
                      const active = categoryFilter === cat.id;
                      const label =
                        cat.id === 'salvos' && customFoods.length > 0
                          ? `Salvos (${customFoods.length})`
                          : cat.label;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleCategoryFilterChange(cat.id)}
                          className={`text-xs font-bold px-3 py-1.5 min-h-[40px] rounded-xl border transition ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                              : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {categoryFilter === 'salvos' && (
                    <div className="flex items-center justify-between gap-2 bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2">
                      <span className="text-[11px] text-slate-300 tabular-nums">
                        {customFoods.length > 0
                          ? `${customFoods.length} alimentos salvos neste dispositivo`
                          : 'Nenhum alimento personalizado salvo ainda'}
                      </span>
                      {customFoods.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCustomFoodsOpen(true)}
                          className="text-xs font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 shrink-0"
                        >
                          Editar ou excluir
                        </button>
                      )}
                    </div>
                  )}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={searchFilter}
                      onChange={(e) => handleSearchFilterChange(e.target.value)}
                      placeholder="Filtrar alimento (ex: arroz, frango, ovo, pão)..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 min-h-[44px] text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <ThemedSelect
                    title="Escolher Alimento"
                    subtitle={
                      filteredCatalog.length > 0
                        ? `${filteredCatalog.length} opções disponíveis`
                        : 'Nenhum alimento encontrado neste filtro'
                    }
                    ariaLabel="Selecionar alimento"
                    searchable
                    searchPlaceholder="Buscar alimento pelo nome..."
                    emptyText="Nenhum alimento nesta categoria ou filtro."
                    value={
                      filteredCatalog.some((i) => i.id === activeTemplate.id)
                        ? activeTemplate.id
                        : filteredCatalog[0]?.id || ''
                    }
                    onChange={handleSelectCatalog}
                    options={filteredCatalog.map((item) => {
                      const unitSuffix =
                        item.unit === 'un'
                          ? 'por unidade'
                          : item.unit === 'ml'
                            ? 'por 100 ml'
                            : 'por 100 g';
                      const isRecent = getCatalogItemRecentRank(item) !== undefined;
                      return {
                        value: item.id,
                        label: item.name,
                        sublabel: `${unitSuffix} · P: ${item.protPer100}g · C: ${item.carbPer100}g · G: ${item.fatPer100}g`,
                        badge: `${item.calPer100} kcal`,
                        tag: isRecent ? 'Recente' : undefined,
                      };
                    })}
                  />
                </div>
              )}

              {loggerMode === 'online' && (
                <div className="bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" /> Busca Online de Alimentos
                    </span>
                    <span className="text-[11px] text-slate-400">g ou ml automático</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Pesquise comidas, receitas ou bebidas (ex: suco de laranja, torta de frango, strogonoff).
                  </p>
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <input
                      type="text"
                      value={aiQuery}
                      onChange={(e) => setAiQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAiSearch();
                        }
                      }}
                      placeholder="Ex: torta de frango, suco de laranja, strogonoff..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[44px] text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                    <button
                      type="button"
                      disabled={aiSearching}
                      onClick={handleAiSearch}
                      className="w-full sm:w-auto shrink-0 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-xs px-4 py-2 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>{aiSearching ? 'Buscando...' : 'Buscar'}</span>
                    </button>
                  </div>
                  {aiStatus && (
                    <div
                      className={`text-[11px] rounded-xl px-3 py-2 border leading-relaxed ${
                        aiStatus.type === 'success'
                          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                          : aiStatus.type === 'error'
                            ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                            : 'bg-sky-950/60 border-sky-500/40 text-sky-200'
                      }`}
                    >
                      {aiStatus.message}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400 pt-0.5">
                    Selecionado: <strong className="text-slate-200">{activeTemplate.name}</strong>
                  </div>
                </div>
              )}

              {loggerMode === 'manual' && (
                <div className="space-y-2.5 bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
                  <input
                    type="text"
                    value={customFoodName}
                    onChange={(e) => setCustomFoodName(e.target.value)}
                    placeholder="Nome do alimento (ex: Bolo de cenoura)"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">Kcal por base</label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        value={customBaseCal}
                        onChange={(e) => setCustomBaseCal(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[40px] text-xs text-white tabular-nums outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">Medida base</label>
                      <ThemedSelect
                        title="Medida Base"
                        ariaLabel="Medida base"
                        value={customUnitType}
                        onChange={(val) => {
                          const u = val as FoodUnit;
                          setCustomUnitType(u);
                          setQuantity(u === 'un' ? '1' : '100');
                        }}
                        options={[
                          { value: 'g', label: 'Por 100 gramas (g)' },
                          { value: 'un', label: 'Por 1 unidade' },
                          { value: 'ml', label: 'Por 100 ml' },
                        ]}
                        className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[40px] text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {loggerMode !== 'smart' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">{qtyUnitLabel}</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {portionChips.map((chip) => {
                      const selectedChip = Number(quantity) === chip.value;
                      return (
                        <button
                          key={`${chip.label}-${chip.value}`}
                          type="button"
                          onClick={() => setQuantity(String(chip.value))}
                          className={`text-xs font-semibold px-3 py-1.5 min-h-[40px] rounded-xl border transition tabular-nums ${
                            selectedChip
                              ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                              : 'bg-slate-950/75 border-slate-800 text-slate-200 hover:border-slate-600 hover:text-white'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="number"
                    required
                    min={0.5}
                    max={3000}
                    step="any"
                    aria-label={qtyUnitLabel}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div className="bg-slate-950 border border-emerald-500/30 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold text-slate-400 block">Cálculo Automático do Item</span>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 text-xs font-semibold text-slate-200 tabular-nums">
                      <span className="text-fuchsia-300">Prot: {previewProt}g</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-amber-300">Carb: {previewCarb}g</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-teal-300">Gord: {previewFat}g</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-2xl font-black text-emerald-400 tabular-nums">{previewKcal}</span>
                    <span className="text-xs font-bold text-emerald-400 block leading-none">kcal</span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] text-white font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                >
                  <PlusCircle className="w-4 h-4" /> Adicionar à Refeição
                </button>
              </>
            )}

            <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Dúvida entre opções?</span>
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-sky-300 px-2.5 min-h-[40px] rounded-xl hover:bg-slate-800/70 transition whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Comparar 2 alimentos
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Utensils className="w-5 h-5 text-emerald-400" />
                <span>Alimentos Registrados</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {dayData.foods.length}{' '}
                {dayData.foods.length === 1 ? 'alimento registrado' : 'alimentos registrados'} em{' '}
                {formatDateBR(selectedDate)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFavoritesOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3 min-h-[44px] rounded-xl transition"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Favoritos{favoriteMeals.length > 0 ? ` (${favoriteMeals.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => setCopyMealState({ open: true, initialMeal: mealCategory })}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-3 min-h-[44px] rounded-xl transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar refeição</span>
              </button>
              <div ref={foodsOverflowRef} className="relative">
                <button
                  type="button"
                  aria-label="Mais ações do dia"
                  title="Mais ações do dia"
                  aria-expanded={foodsOverflowOpen}
                  onClick={() => setFoodsOverflowOpen((v) => !v)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-xl transition"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {foodsOverflowOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-1.5 z-30 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFoodsOverflowOpen(false);
                        onCopyFromYesterday();
                      }}
                      className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-sky-300 hover:bg-slate-800 transition flex items-center gap-2"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Dia inteiro de ontem{yesterdayFoodsCount > 0 ? ` (${yesterdayFoodsCount})` : ''}
                      </span>
                    </button>
                    {dayData.foods.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFoodsOverflowOpen(false);
                          onRequestClearTodayFoods();
                        }}
                        className="w-full text-left px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/15 transition flex items-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Limpar Dia</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {dayData.foods.length === 0 ? (() => {
            const yesterdayISO = getPreviousDateISO(selectedDate);
            const currentHourMeal = getDefaultMealByLocalHour();
            const yesterdayMealItems = (days[yesterdayISO]?.foods || []).filter(
              (f) => f.meal === currentHourMeal,
            );
            const yesterdayMealKcal = Math.round(
              yesterdayMealItems.reduce((acc, item) => acc + (Number(item.calories) || 0), 0),
            );
            const yesterdayMealProtein = formatProteinGramsBR(
              yesterdayMealItems.reduce((acc, item) => acc + (Number(item.protein) || 0), 0),
            );

            return (
              <div className="text-center py-8 px-4 bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl space-y-4">
                <div>
                  <p className="text-sm font-semibold text-slate-200">Nenhum alimento registrado neste dia</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Use o formulário ao lado, Favoritos ou Copiar refeição para preencher o dia.
                  </p>
                </div>
                {yesterdayMealItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onCopyMealFromDate(yesterdayISO, currentHourMeal, currentHourMeal)}
                    className="w-full max-w-sm mx-auto flex items-center gap-3 px-4 py-3 min-h-[52px] rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-[0.99] border border-emerald-500/40 text-left transition shadow-sm shadow-emerald-500/10"
                  >
                    <span className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                      <Copy className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-extrabold text-white leading-snug">
                        Repetir {currentHourMeal} de ontem
                      </span>
                      <span className="block text-xs font-medium text-emerald-200/90 tabular-nums mt-0.5">
                        {yesterdayMealItems.length}{' '}
                        {yesterdayMealItems.length === 1 ? 'item' : 'itens'} · {yesterdayMealKcal} kcal ·{' '}
                        {yesterdayMealProtein} g proteína
                      </span>
                    </span>
                  </button>
                )}
              </div>
            );
          })() : (
            <div className="space-y-4">
              {MEAL_CATEGORIES.map(({ value: mealName }) => {
                const items = dayData.foods.filter((f) => f.meal === mealName);
                if (!items.length) return null;
                const mealKcal = Math.round(items.reduce((acc, i) => acc + (Number(i.calories) || 0), 0));
                return (
                  <div key={mealName} className="bg-slate-950/60 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                      <span className="text-xs font-extrabold text-emerald-400">{mealName}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCopyMealState({ open: true, initialMeal: mealName })}
                          title={`Repetir ${mealName} de outro dia`}
                          aria-label={`Repetir ${mealName} de outro dia`}
                          className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center text-sky-300 hover:text-sky-200 hover:bg-sky-500/15 rounded-xl transition"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavingFavoriteMeal(mealName)}
                          title={`Salvar ${mealName} como favorito`}
                          aria-label={`Salvar ${mealName} como favorito`}
                          className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center text-amber-300 hover:text-amber-200 hover:bg-amber-500/15 rounded-xl transition"
                        >
                          <BookmarkPlus className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-extrabold text-white tabular-nums pl-1 whitespace-nowrap">
                          {mealKcal} kcal
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {items.map((item) => {
                        const qtyLabel =
                          item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`;
                        return (
                          <div
                            key={item.id}
                            className="bg-slate-900/95 border border-slate-800 rounded-xl px-3 sm:px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2 sm:block">
                                <p className="text-xs sm:text-sm font-bold text-white leading-snug break-words sm:truncate">
                                  {item.name}
                                </p>
                                <span className="sm:hidden text-xs font-extrabold text-emerald-400 tabular-nums shrink-0 whitespace-nowrap pt-0.5">
                                  {item.calories} kcal
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 mt-1 sm:mt-0.5">
                                <p className="text-xs text-slate-300 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                                  {item.time && <span className="text-slate-400">{item.time} ·</span>}
                                  <span className="font-semibold text-slate-200">{qtyLabel}</span>
                                  <span className="text-slate-600">·</span>
                                  <span className="text-fuchsia-300 font-semibold">P {item.protein}g</span>
                                  <span className="text-amber-300 font-semibold">C {item.carbs}g</span>
                                  <span className="text-teal-300 font-semibold">G {item.fat}g</span>
                                </p>
                                <div className="flex sm:hidden items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setEditingLoggedItem(item)}
                                    title="Editar quantidade ou mover refeição"
                                    aria-label={`Editar ${item.name}`}
                                    className="text-slate-300 hover:text-sky-400 hover:bg-sky-500/10 transition min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRequestRemoveFood(item)}
                                    title="Remover item"
                                    aria-label={`Remover ${item.name}`}
                                    className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                            <div className="hidden sm:flex items-center gap-0.5 shrink-0">
                              <span className="text-xs font-extrabold text-emerald-400 tabular-nums mr-1.5 whitespace-nowrap">
                                {item.calories} kcal
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingLoggedItem(item)}
                                title="Editar quantidade ou mover refeição"
                                aria-label={`Editar ${item.name}`}
                                className="text-slate-300 hover:text-sky-400 hover:bg-sky-500/10 transition min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestRemoveFood(item)}
                                title="Remover item"
                                aria-label={`Remover ${item.name}`}
                                className="text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <EditLoggedFoodModal
        item={editingLoggedItem}
        onClose={() => setEditingLoggedItem(null)}
        onSave={onUpdateLoggedFood}
      />

      <CustomFoodsModal
        open={customFoodsOpen}
        customFoods={customFoods}
        onClose={() => setCustomFoodsOpen(false)}
        onUpdateFood={onUpdateCustomFood}
        onDeleteFood={onDeleteCustomFood}
      />

      <FavoriteMealsModal
        open={favoritesOpen}
        favorites={favoriteMeals}
        onClose={() => setFavoritesOpen(false)}
        onApplyFavorite={onApplyFavoriteMeal}
        onDeleteFavorite={onDeleteFavoriteMeal}
      />

      <SaveFavoriteModal
        mealName={savingFavoriteMeal}
        itemsCount={
          savingFavoriteMeal
            ? dayData.foods.filter((f) => f.meal === savingFavoriteMeal).length
            : 0
        }
        onClose={() => setSavingFavoriteMeal(null)}
        onConfirm={(favoriteTitle) => {
          if (!savingFavoriteMeal) return;
          const itemsToSave = dayData.foods.filter((f) => f.meal === savingFavoriteMeal);
          onSaveFavoriteMeal(favoriteTitle, savingFavoriteMeal, itemsToSave);
        }}
      />

      <CopyMealModal
        open={copyMealState.open}
        selectedDate={selectedDate}
        initialMeal={copyMealState.initialMeal}
        days={days}
        onClose={() => setCopyMealState({ open: false, initialMeal: null })}
        onCopyMeal={onCopyMealFromDate}
      />

      <WaterPresetsModal
        open={waterPresetsOpen}
        presets={waterPresets}
        onClose={() => setWaterPresetsOpen(false)}
        onSavePresets={onUpdateWaterPresets}
      />

      <WaterReminderModal
        open={waterReminderOpen}
        reminder={reminder}
        onClose={() => setWaterReminderOpen(false)}
        onToggleReminder={onToggleReminder}
        onChangeReminderInterval={onChangeReminderInterval}
        onUpdateQuietHours={onUpdateQuietHours}
        onRequestPushPermission={onRequestPushPermission}
        onTestReminder={onTestReminder}
      />

      <SupplementsModal
        open={supplementsModalOpen}
        supplements={supplements}
        onClose={() => setSupplementsModalOpen(false)}
        onAddSupplement={onAddSupplement}
        onRemoveSupplement={onRemoveSupplement}
      />

      <CompareFoodsModal
        open={compareModalOpen}
        catalog={fullCatalog}
        onClose={() => setCompareModalOpen(false)}
        onSelectFood={(foodId, qty) => {
          setLoggerMode('catalog');
          setActiveAiFood(null);
          setCategoryFilter('todos');
          setSearchFilter('');
          setSelectedCatalogId(foodId);
          setQuantity(String(qty));
          scrollToFoodLogger();
        }}
      />

      <SmartMacroSuggestionsModal
        open={smartSuggestionsOpen}
        defaultMeal={mealCategory}
        remKcal={calDiff}
        remProt={targets.proteinGrams - totals.prot}
        remCarb={targets.carbGrams - totals.carb}
        remFat={targets.fatGrams - totals.fat}
        pendingWhey={pendingWhey}
        catalog={fullCatalog}
        onClose={() => setSmartSuggestionsOpen(false)}
        onAddItems={(items) =>
          onAddMultipleFoods(
            items.map((it) => ({
              ...it,
              time: it.time || foodTime || getCurrentTimeHHMM(),
            })),
          )
        }
      />

      <WorkoutModal
        open={workoutModalOpen}
        selectedDateLabel={formatDateBR(selectedDate)}
        userWeightKg={userWeightKg}
        workouts={dayWorkouts}
        workoutCalorieCredit={workoutCalorieCredit}
        onToggleCalorieCredit={onToggleWorkoutCalorieCredit}
        onAddWorkout={onAddWorkout}
        onUpdateWorkout={onUpdateWorkout}
        onRemoveWorkout={onRemoveWorkout}
        onClose={() => setWorkoutModalOpen(false)}
      />
    </section>
  );
};
