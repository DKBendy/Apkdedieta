import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Bell,
  BellRing,
  Bookmark,
  BookmarkPlus,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Droplets,
  Flame,
  Lightbulb,
  ListChecks,
  Pencil,
  Pill,
  PlusCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { FOOD_CATALOG, MEAL_CATEGORIES } from '../data/foods';
import type {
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
  WorkoutLog,
} from '../types/nutriflow';
import {
  computeActiveStreaks,
  formatDateBR,
  getCurrentTimeHHMM,
  getFoodCatalogCategory,
  getHouseholdMeasures,
  getTodayISO,
  normalizeSearchText,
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
import { isRunningInCapacitorNative } from '../utils/notifications';
import { ApkUpdateCard } from './ApkUpdateCard';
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

interface DashboardTabProps {
  selectedDate: string;
  todayISO?: string;
  dayData: DayData;
  days: Record<string, DayData>;
  yesterdayFoodsCount: number;
  targets: NutritionTargets;
  userWeightKg: number;
  reminder: ReminderSettings;
  customFoods: FoodCatalogItem[];
  favoriteMeals: FavoriteMeal[];
  waterPresets: WaterPreset[];
  supplements: SupplementItem[];
  workoutCalorieCredit: boolean;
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
  onResetWater: () => void;
  onUpdateWaterPresets: (next: WaterPreset[]) => void;
  onAddSupplement: (item: Omit<SupplementItem, 'id'>) => void;
  onRemoveSupplement: (id: string) => void;
  onToggleSupplementTaken: (id: string) => void;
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

export const DashboardTab: React.FC<DashboardTabProps> = ({
  selectedDate,
  todayISO: todayISOProp,
  dayData,
  days,
  yesterdayFoodsCount,
  targets,
  userWeightKg,
  reminder,
  customFoods,
  favoriteMeals,
  waterPresets,
  supplements,
  workoutCalorieCredit,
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
  onResetWater,
  onUpdateWaterPresets,
  onAddSupplement,
  onRemoveSupplement,
  onToggleSupplementTaken,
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
  const [showMobileApkBanner, setShowMobileApkBanner] = useState<boolean>(() => {
    if (isRunningInCapacitorNative()) return true;
    if (typeof window === 'undefined') return false;
    const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent || '',
    );
    return isMobileUa || window.innerWidth < 768;
  });

  useEffect(() => {
    if (isRunningInCapacitorNative()) {
      setShowMobileApkBanner(true);
      return;
    }
    const updateVisibility = () => {
      const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent || '',
      );
      setShowMobileApkBanner(isMobileUa || window.innerWidth < 768);
    };
    window.addEventListener('resize', updateVisibility);
    return () => window.removeEventListener('resize', updateVisibility);
  }, []);
  const activeTodayISO = todayISOProp || getTodayISO();
  const [customWater, setCustomWater] = useState('');
  const [mealCategory, setMealCategory] = useState<MealCategory>('Café da Manhã');
  const [foodTime, setFoodTime] = useState<string>(() => getCurrentTimeHHMM());

  useEffect(() => {
    setFoodTime(getCurrentTimeHHMM());
  }, [selectedDate, activeTodayISO]);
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

  const filteredCatalog = useMemo(() => {
    const q = normalizeSearchText(searchFilter);
    return fullCatalog.filter((item) => {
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
  }, [searchFilter, categoryFilter, fullCatalog, customIdsSet]);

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
    let kcal = 0;
    let prot = 0;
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
  }, [dayData.foods]);

  const dayWorkouts = useMemo(() => dayData.workouts || [], [dayData.workouts]);
  const burnedKcal = useMemo(
    () => dayWorkouts.reduce((acc, w) => acc + (Number(w.caloriesBurned) || 0), 0),
    [dayWorkouts],
  );
  const effectiveCalorieTarget =
    targets.targetCalories + (workoutCalorieCredit ? burnedKcal : 0);

  const calDiff = effectiveCalorieTarget - totals.kcal;
  const calPct = Math.min(100, Math.round((totals.kcal / Math.max(1, effectiveCalorieTarget)) * 100));

  const water = Number(dayData.water) || 0;
  const waterPct = Math.min(100, Math.round((water / Math.max(1, targets.waterTarget)) * 100));
  const waterRem = Math.max(0, targets.waterTarget - water);

  const calGoalHit =
    totals.kcal > 0 &&
    totals.kcal >= effectiveCalorieTarget * 0.9 &&
    totals.kcal <= effectiveCalorieTarget * 1.1;
  const protGoalHit = targets.proteinGrams > 0 && totals.prot >= targets.proteinGrams;
  const waterGoalHit = targets.waterTarget > 0 && water >= targets.waterTarget;
  const completedGoalsCount = [calGoalHit, protGoalHit, waterGoalHit].filter(Boolean).length;

  const streaks = useMemo(
    () => computeActiveStreaks(days, targets.waterTarget, activeTodayISO),
    [days, targets.waterTarget, activeTodayISO],
  );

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
    const firstMatch = fullCatalog.find((item) => {
      if (cat === 'salvos' && !customIdsSet.has(item.id)) return false;
      if (cat !== 'todos' && cat !== 'salvos' && getFoodCatalogCategory(item) !== cat) return false;
      if (q && !normalizeSearchText(item.name).includes(q)) return false;
      return true;
    });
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
    <section className="space-y-6">
      {/* Faixa de Sequência Ativa + Ações Rápidas (Receitas & Lista de Compras) */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-2xl border ${
                streaks.mealCurrentStreak > 0
                  ? 'bg-orange-500/15 border-orange-500/35 text-orange-400'
                  : 'bg-slate-950 border-slate-800 text-slate-500'
              }`}
            >
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-white tabular-nums">
                  {streaks.mealCurrentStreak > 0
                    ? `${streaks.mealCurrentStreak} ${streaks.mealCurrentStreak === 1 ? 'dia seguido' : 'dias seguidos'}`
                    : 'Comece sua sequência hoje'}
                </span>
                {streaks.mealBestStreak >= 2 && (
                  <span className="text-[10px] font-bold bg-slate-950 text-slate-300 border border-slate-800 px-2 py-0.5 rounded-lg tabular-nums">
                    Recorde: {streaks.mealBestStreak}d
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {streaks.mealTodayLogged
                  ? 'Hoje garantido · continua contando no seu histórico'
                  : 'Registre 1 refeição hoje para somar mais 1 dia'}
              </p>
            </div>
          </div>

          <div className="hidden sm:block h-8 w-px bg-slate-800" />

          <div className="flex items-center gap-2 text-xs">
            <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-slate-300 font-semibold tabular-nums">
              Água na meta:{' '}
              <strong className="text-sky-300">
                {streaks.waterCurrentStreak}{' '}
                {streaks.waterCurrentStreak === 1 ? 'dia seguido' : 'dias seguidos'}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <WorkoutSummaryQuickButton
            workoutsCount={dayWorkouts.length}
            burnedKcal={burnedKcal}
            onClick={() => setWorkoutModalOpen(true)}
          />
        </div>
      </div>

      {showMobileApkBanner && (
        <ApkUpdateCard variant="compact" onFeedback={onFeedback} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-6 border border-slate-800 flex flex-col justify-between">
          <div>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Flame className="w-5 h-5 text-orange-400" />
                  <span>Balanço Calórico Diário</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {targets.goalCfg.label} · {targets.isManualMacros ? 'Metas manuais ativas' : 'Cálculo automático com base na TMB'}
                </p>
              </div>
              {burnedKcal > 0 && (
                <button
                  type="button"
                  onClick={() => setWorkoutModalOpen(true)}
                  className="text-[11px] font-bold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 px-2.5 py-1 rounded-xl transition tabular-nums"
                >
                  {workoutCalorieCredit ? `+${burnedKcal} kcal treino ativo` : `Treino: -${burnedKcal} kcal`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 my-4 text-center">
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
                <span className="text-xs text-slate-400 block font-medium">Meta Diária</span>
                <span className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                  {effectiveCalorieTarget}
                </span>
                <span className="text-[11px] text-slate-500 block">
                  {burnedKcal > 0 && workoutCalorieCredit
                    ? `kcal (${targets.targetCalories}+${burnedKcal})`
                    : 'kcal'}
                </span>
              </div>
              <div className="bg-emerald-500/10 rounded-2xl p-3 border border-emerald-500/25">
                <span className="text-xs text-emerald-400 block font-medium">Consumidas</span>
                <span className="text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums">
                  {totals.kcal}
                </span>
                <span className="text-[11px] text-emerald-500 block">kcal</span>
              </div>
              <div
                className={`rounded-2xl p-3 border ${
                  calDiff >= 0
                    ? 'bg-slate-950/70 border-slate-800'
                    : 'bg-amber-500/10 border-amber-500/30'
                }`}
              >
                <span className="text-xs text-slate-400 block font-medium">
                  {calDiff >= 0 ? 'Restantes' : 'Excedente'}
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                  {Math.abs(calDiff)}
                </span>
                <span className="text-[11px] text-slate-500 block">kcal</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-slate-400">Progresso da meta</span>
                <span className="text-emerald-400 tabular-nums">{calPct}%</span>
              </div>
              <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${calPct}%` }}
                />
              </div>
            </div>

            {/* Destaque de Metas Batidas no Dia */}
            <div
              className={`mt-4 rounded-2xl p-3 border transition ${
                completedGoalsCount === 3
                  ? 'bg-emerald-500/15 border-emerald-400/45'
                  : completedGoalsCount > 0
                    ? 'bg-slate-950/75 border-emerald-500/25'
                    : 'bg-slate-950/50 border-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                  <Award
                    className={`w-3.5 h-3.5 ${
                      completedGoalsCount === 3
                        ? 'text-amber-300'
                        : completedGoalsCount > 0
                          ? 'text-emerald-400'
                          : 'text-slate-500'
                    }`}
                  />
                  {completedGoalsCount === 3
                    ? 'Dia perfeito! Todas as metas de hoje batidas'
                    : completedGoalsCount > 0
                      ? `Metas de hoje concluídas (${completedGoalsCount}/3)`
                      : 'Conquistas de hoje (0/3)'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Calorias na faixa', done: calGoalHit },
                  { label: 'Proteína batida', done: protGoalHit },
                  { label: 'Água 100%', done: waterGoalHit },
                ].map((goalItem) => (
                  <div
                    key={goalItem.label}
                    className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 border text-[10px] font-semibold transition ${
                      goalItem.done
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : 'bg-slate-900/60 border-slate-800 text-slate-500'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3 h-3 shrink-0 ${
                        goalItem.done ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    />
                    <span className="truncate">{goalItem.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-slate-300">Macros Consumidos / Meta</span>
              <span className="text-xs font-medium text-slate-400 tabular-nums">
                TMB: {targets.tmb} kcal · GET: {targets.tdee} kcal
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  label: 'Proteínas',
                  val: totals.prot,
                  target: targets.proteinGrams,
                  wrapCls: 'bg-slate-950/75 border-slate-800',
                  valTextCls: 'text-rose-400',
                  barCls: 'bg-rose-400',
                },
                {
                  label: 'Carboidratos',
                  val: totals.carb,
                  target: targets.carbGrams,
                  wrapCls: 'bg-slate-950/75 border-slate-800',
                  valTextCls: 'text-amber-400',
                  barCls: 'bg-amber-400',
                },
                {
                  label: 'Gorduras',
                  val: totals.fat,
                  target: targets.fatGrams,
                  wrapCls: 'bg-slate-950/75 border-slate-800',
                  valTextCls: 'text-teal-400',
                  barCls: 'bg-teal-400',
                },
              ].map((m) => {
                const safeTarget = Math.max(1, m.target);
                const pct = Math.min(100, Math.round((m.val / safeTarget) * 100));
                const diff = Math.round((m.target - m.val) * 10) / 10;
                const statusText =
                  diff > 0
                    ? `Faltam ${diff}g`
                    : diff === 0
                      ? 'Meta atingida!'
                      : `+${Math.abs(diff)}g acima`;
                return (
                  <div key={m.label} className={`border p-3 rounded-2xl space-y-1.5 ${m.wrapCls}`}>
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[11px] font-medium text-slate-300">{m.label}</p>
                      <span className="text-[10px] font-bold text-slate-400 tabular-nums">{pct}%</span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-white tabular-nums truncate">
                      <span className={m.valTextCls}>{m.val}</span>/{m.target}g
                    </p>
                    <div className="w-full h-1.5 bg-slate-950/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${m.barCls}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 tabular-nums">{statusText}</p>
                  </div>
                );
              })}
            </div>

            {(() => {
              const protRem = Math.round((targets.proteinGrams - totals.prot) * 10) / 10;
              const carbRem = Math.round((targets.carbGrams - totals.carb) * 10) / 10;
              const suggestions: string[] = [];

              if (protRem >= 6) {
                const chickenG = Math.max(30, Math.round(((protRem / 32) * 100) / 10) * 10);
                const eggs = Math.max(1, Math.round(protRem / 6.3));
                const meatG = Math.max(30, Math.round(((protRem / 26.5) * 100) / 10) * 10);
                suggestions.push(
                  `Faltam ${protRem}g de proteína ≈ ${chickenG}g de frango, ${meatG}g de carne ou ${eggs} ${eggs === 1 ? 'ovo' : 'ovos'}`,
                );
              }

              if (carbRem >= 15 && calDiff > 60) {
                const riceG = Math.max(40, Math.round(((carbRem / 28) * 100) / 10) * 10);
                const riceSpoons = Math.max(1, Math.round(riceG / 25));
                const bananas = Math.max(1, Math.round(carbRem / 17));
                suggestions.push(
                  `Faltam ${carbRem}g de carbo ≈ ${riceSpoons} col. sopa de arroz (${riceG}g) ou ${bananas} ${bananas === 1 ? 'banana' : 'bananas'}`,
                );
              }

              if (suggestions.length === 0 && calDiff >= 120) {
                const eggSandwiches = Math.max(1, Math.round(calDiff / 245));
                suggestions.push(
                  `Ainda cabem ${calDiff} kcal hoje ≈ ${
                    calDiff <= 220
                      ? '1 pão com manteiga ou 1 banana com aveia'
                      : `${eggSandwiches} ${eggSandwiches === 1 ? 'pão com ovo' : 'pães com ovo'} (~${eggSandwiches * 245} kcal)`
                  }`,
                );
              }

              if (suggestions.length === 0 && calDiff < -120) {
                suggestions.push(
                  `Você passou ${Math.abs(calDiff)} kcal da meta; priorize água e saladas leves até o fim do dia.`,
                );
              }

              if (suggestions.length === 0) return null;

              return (
                <div className="mt-3 bg-slate-950/75 border border-slate-800 rounded-2xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5" />
                      O que falta hoje em comida simples
                    </span>
                    <button
                      type="button"
                      onClick={() => setSmartSuggestionsOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 px-2.5 py-1 rounded-lg transition whitespace-nowrap"
                    >
                      <Sparkles className="w-3 h-3" /> Completar minha meta
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {suggestions.map((line, i) => (
                      <p key={i} className="text-[11px] text-slate-300 leading-snug tabular-nums">
                        • {line}
                      </p>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-slate-900 border border-slate-800 text-white rounded-3xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Droplets className="w-5 h-5 text-sky-400" />
                  <span>Hidratação Diária</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setWaterReminderOpen(true)}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 min-h-[36px] rounded-xl border transition whitespace-nowrap ${
                    reminder.enabled
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {reminder.enabled ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5 text-sky-400" />}
                  <span>{reminder.enabled ? `Ativo · ${reminder.intervalMinutes}m` : 'Lembretes'}</span>
                </button>
              </div>

              <div className="my-4 flex items-end justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1.5 tabular-nums">
                    <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                      {water}
                    </span>
                    <span className="text-sky-400 text-sm font-semibold">/ {targets.waterTarget} ml</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    {waterRem > 0
                      ? `Faltam ${waterRem} ml para sua meta (${waterPct}%)`
                      : `Meta diária de ${targets.waterTarget} ml concluída!`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onResetWater}
                  title="Zerar água de hoje"
                  aria-label="Zerar água de hoje"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl transition text-slate-400 hover:text-sky-300"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden p-0.5 mb-5 border border-slate-800">
                <div
                  className="h-full bg-sky-400 rounded-full transition-all duration-300"
                  style={{ width: `${waterPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-slate-400">Atalhos rápidos</span>
                <button
                  type="button"
                  onClick={() => setWaterPresetsOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300 px-2 py-1 rounded-lg hover:bg-sky-500/10 transition"
                >
                  <SlidersHorizontal className="w-3 h-3" /> Ajustar copos
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 mb-3">
                {waterPresets.map((btn, idx) => (
                  <button
                    key={`${btn.label}-${idx}`}
                    type="button"
                    onClick={() => onAddWater(btn.ml)}
                    className="bg-slate-950/80 hover:bg-sky-500/15 active:scale-95 border border-sky-500/25 rounded-2xl py-2.5 px-2 min-h-[48px] flex flex-col items-center justify-center transition"
                  >
                    <span className="text-xs font-bold text-white tabular-nums">+{btn.ml} ml</span>
                    <span className="text-[10px] text-sky-400 truncate max-w-full">{btn.label}</span>
                  </button>
                ))}
              </div>

              <form onSubmit={handleCustomWaterSubmit} className="flex gap-2">
                <input
                  type="number"
                  min={10}
                  max={3000}
                  placeholder="Outro valor (ml)..."
                  value={customWater}
                  onChange={(e) => setCustomWater(e.target.value)}
                  className="w-full bg-slate-950 placeholder-slate-500 text-white text-xs rounded-xl px-3 py-2 min-h-[44px] border border-slate-800 focus:outline-none focus:border-sky-400 tabular-nums"
                />
                <button
                  type="submit"
                  className="bg-sky-400 text-slate-950 hover:bg-sky-300 font-bold text-xs px-4 py-2 min-h-[44px] rounded-xl transition shrink-0 whitespace-nowrap"
                >
                  Adicionar
                </button>
              </form>
            </div>
          </div>

          {/* Checklist Diário de Suplementos e Vitaminas */}
          {(() => {
            const takenSet = new Set(dayData.takenSupplements || []);
            const takenCount = supplements.filter((s) => takenSet.has(s.id)).length;
            return (
              <div className="bg-slate-900 rounded-3xl p-5 border border-slate-800 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-white flex items-center gap-2">
                        <Pill className="w-4 h-4 text-amber-400" />
                        <span>Suplementos & Vitaminas</span>
                      </h2>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {supplements.length === 0
                          ? 'Creatina, vitaminas ou remédios diários'
                          : `${takenCount} de ${supplements.length} tomados em ${formatDateBR(selectedDate)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSupplementsModalOpen(true)}
                      className="text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3 py-1.5 min-h-[36px] rounded-xl transition whitespace-nowrap shrink-0"
                    >
                      {supplements.length === 0 ? 'Configurar' : 'Gerenciar'}
                    </button>
                  </div>

                  {supplements.length > 0 && (
                    <div className="mt-3 space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                      {supplements.map((sup) => {
                        const taken = takenSet.has(sup.id);
                        return (
                          <button
                            key={sup.id}
                            type="button"
                            onClick={() => onToggleSupplementTaken(sup.id)}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[44px] rounded-xl border text-left transition ${
                              taken
                                ? 'bg-emerald-500/15 border-emerald-500/40'
                                : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                                  taken
                                    ? 'bg-emerald-500 border-emerald-400 text-white'
                                    : 'bg-slate-900 border-slate-700 text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-bold truncate ${
                                    taken ? 'text-emerald-200 line-through' : 'text-white'
                                  }`}
                                >
                                  {sup.name}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {sup.dose}{sup.timeHint ? ` · ${sup.timeHint}` : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold shrink-0 ${
                                taken ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {taken ? 'Tomado' : 'Marcar'}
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          ref={foodLoggerRef}
          className={`lg:col-span-5 bg-slate-900 rounded-3xl p-6 border transition-all duration-300 scroll-mt-20 ${
            loggerHighlighted
              ? 'border-emerald-400/70 ring-2 ring-emerald-500/35'
              : 'border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-400" />
              <span>Registrar Alimento</span>
            </h3>
            <div className="flex items-center gap-1.5">
              {customFoods.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCustomFoodsOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-1.5 min-h-[34px] rounded-xl transition whitespace-nowrap"
                >
                  <ListChecks className="w-3.5 h-3.5" /> Salvos ({customFoods.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setCompareModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 px-2.5 py-1.5 min-h-[34px] rounded-xl transition whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Comparar 2
              </button>
            </div>
          </div>

          <form onSubmit={handleAddFoodSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8">
                <label className="block text-xs font-semibold text-slate-300 mb-1">1. Qual refeição?</label>
                <ThemedSelect
                  title="Qual refeição?"
                  ariaLabel="Qual refeição?"
                  value={mealCategory}
                  onChange={(val) => setMealCategory(val as MealCategory)}
                  options={MEAL_CATEGORIES.map((m) => ({
                    value: m.value,
                    label: m.label,
                  }))}
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Horário</span>
                </label>
                <input
                  type="time"
                  aria-label="Horário da refeição"
                  value={foodTime}
                  onChange={(e) => setFoodTime(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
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
                      className={`py-2 px-2 min-h-[38px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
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

                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <button
                      type="button"
                      disabled={smartAnalyzing}
                      onClick={() => smartPhotoInputRef.current?.click()}
                      className="bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-bold text-xs px-3 py-2.5 min-h-[42px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{smartImage ? 'Trocar Foto' : 'Foto da Refeição'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={smartAnalyzing}
                      onClick={handleAnalyzeSmartMeal}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-xs px-3.5 py-2.5 min-h-[42px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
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
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_FILTERS.map((cat) => {
                      const active = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleCategoryFilterChange(cat.id)}
                          className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                              : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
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
                      return {
                        value: item.id,
                        label: item.name,
                        sublabel: `${unitSuffix} · P: ${item.protPer100}g · C: ${item.carbPer100}g · G: ${item.fatPer100}g`,
                        badge: `${item.calPer100} kcal`,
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
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-300">{qtyUnitLabel}</label>
                    <div className="flex flex-wrap gap-1">
                      {(activeTemplate.quick || [50, 100, 150]).map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setQuantity(String(val))}
                          className="text-[11px] font-bold bg-slate-800 hover:bg-emerald-500/20 hover:text-emerald-300 text-slate-300 px-2 py-1 min-h-[30px] rounded-md transition tabular-nums"
                        >
                          {activeTemplate.unit === 'un' ? `${val}un` : `${val}${activeTemplate.unit}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {getHouseholdMeasures(activeTemplate.name, activeTemplate.unit).map((m) => (
                      <button
                        key={m.label}
                        type="button"
                        onClick={() => setQuantity(String(m.value))}
                        className={`text-[11px] font-semibold px-2.5 py-1 min-h-[30px] rounded-lg border transition tabular-nums ${
                          Number(quantity) === m.value
                            ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    required
                    min={0.5}
                    max={3000}
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div className="bg-slate-950 border border-emerald-500/30 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 block">Cálculo Automático do Item</span>
                    <div className="flex items-center gap-2.5 mt-1 text-xs font-semibold text-slate-300 tabular-nums">
                      <span className="text-rose-400">Prot: {previewProt}g</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-amber-400">Carb: {previewCarb}g</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-teal-400">Gord: {previewFat}g</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-2xl font-black text-emerald-400 tabular-nums">{previewKcal}</span>
                    <span className="text-xs font-bold text-emerald-500 block leading-none">kcal</span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] text-white font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
                >
                  <PlusCircle className="w-4 h-4" /> Adicionar Alimento à Refeição
                </button>
              </>
            )}
          </form>
        </div>

        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-6 border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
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
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-3 py-2 min-h-[38px] rounded-xl transition"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Favoritos{favoriteMeals.length > 0 ? ` (${favoriteMeals.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => setCopyMealState({ open: true, initialMeal: null })}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-3 py-2 min-h-[38px] rounded-xl transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar refeição</span>
              </button>
              <button
                type="button"
                onClick={onCopyFromYesterday}
                title={
                  yesterdayFoodsCount > 0
                    ? `Copiar ${yesterdayFoodsCount} itens do dia anterior`
                    : 'Copiar refeições do dia anterior'
                }
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 px-3 py-2 min-h-[38px] rounded-xl transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Dia inteiro de ontem</span>
              </button>
              {dayData.foods.length > 0 && (
                <button
                  type="button"
                  onClick={onRequestClearTodayFoods}
                  className="text-xs text-rose-400 hover:text-rose-300 font-semibold bg-rose-500/10 border border-rose-500/20 px-3 py-2 min-h-[38px] rounded-xl transition"
                >
                  Limpar Dia
                </button>
              )}
            </div>
          </div>

          {dayData.foods.length === 0 ? (
            <div className="text-center py-10 px-4 bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl">
              <p className="text-sm font-semibold text-slate-300">Nenhum alimento registrado neste dia</p>
              <p className="text-xs text-slate-500 mt-1">
                Use o formulário ao lado, Favoritos ou Copiar refeição para preencher o dia.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {MEAL_CATEGORIES.map(({ value: mealName }) => {
                const items = dayData.foods.filter((f) => f.meal === mealName);
                if (!items.length) return null;
                const mealKcal = Math.round(items.reduce((acc, i) => acc + (Number(i.calories) || 0), 0));
                return (
                  <div key={mealName} className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                      <span className="text-xs font-bold text-emerald-400">{mealName}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCopyMealState({ open: true, initialMeal: mealName })}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 bg-sky-500/10 px-2 py-1 rounded-lg transition"
                        >
                          <Copy className="w-3 h-3" /> Repetir de outro dia
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavingFavoriteMeal(mealName)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 bg-amber-500/10 px-2 py-1 rounded-lg transition"
                        >
                          <BookmarkPlus className="w-3 h-3" /> Favoritar
                        </button>
                        <span className="text-xs font-bold text-slate-300 tabular-nums">{mealKcal} kcal</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {items.map((item) => {
                        const qtyLabel =
                          item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`;
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 bg-slate-900/90 border border-slate-800/80 rounded-xl px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">{item.name}</p>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                {item.time ? `${item.time} · ` : ''}
                                {qtyLabel} · P: {item.protein}g · C: {item.carbs}g · G: {item.fat}g
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-xs font-extrabold text-emerald-400 tabular-nums mr-1">
                                {item.calories} kcal
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingLoggedItem(item)}
                                title="Editar quantidade ou mover refeição"
                                aria-label={`Editar ${item.name}`}
                                className="text-slate-400 hover:text-sky-400 transition min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestRemoveFood(item)}
                                title="Remover item"
                                aria-label={`Remover ${item.name}`}
                                className="text-slate-500 hover:text-rose-400 transition min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
