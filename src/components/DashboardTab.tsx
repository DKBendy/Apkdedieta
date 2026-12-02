import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calculator,
  Droplets,
  Flame,
  PlusCircle,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Utensils,
  Volume2,
} from 'lucide-react';
import { FOOD_CATALOG, MEAL_CATEGORIES } from '../data/foods';
import type {
  DayData,
  FoodCatalogItem,
  FoodUnit,
  LoggedFoodItem,
  MealCategory,
  NutritionTargets,
  ReminderSettings,
} from '../types/nutriflow';
import { formatDateBR, normalizeSearchText } from '../utils/calculations';
import { searchFoodWithAI } from '../utils/foodSearch';

interface DashboardTabProps {
  selectedDate: string;
  dayData: DayData;
  targets: NutritionTargets;
  reminder: ReminderSettings;
  customFoods: FoodCatalogItem[];
  onSaveSearchedFood: (item: FoodCatalogItem) => string;
  onAddWater: (ml: number) => void;
  onResetWater: () => void;
  onToggleReminder: (enabled: boolean) => void;
  onChangeReminderInterval: (minutes: number) => void;
  onRequestPushPermission: () => void;
  onTestReminder: () => void;
  onAddFood: (item: LoggedFoodItem) => void;
  onRemoveFood: (foodId: string) => void;
  onRequestClearTodayFoods: () => void;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  selectedDate,
  dayData,
  targets,
  reminder,
  customFoods,
  onSaveSearchedFood,
  onAddWater,
  onResetWater,
  onToggleReminder,
  onChangeReminderInterval,
  onRequestPushPermission,
  onTestReminder,
  onAddFood,
  onRemoveFood,
  onRequestClearTodayFoods,
}) => {
  const [customWater, setCustomWater] = useState('');
  const [mealCategory, setMealCategory] = useState<MealCategory>('Café da Manhã');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedCatalogId, setSelectedCatalogId] = useState(FOOD_CATALOG[0].id);
  const [activeAiFood, setActiveAiFood] = useState<FoodCatalogItem | null>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ message: string; type: 'info' | 'success' | 'error' } | null>(null);

  const [customFoodName, setCustomFoodName] = useState('');
  const [customBaseCal, setCustomBaseCal] = useState('150');
  const [customUnitType, setCustomUnitType] = useState<FoodUnit>('g');
  const [quantity, setQuantity] = useState('100');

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
    const q = searchFilter.toLowerCase().trim();
    if (!q) return fullCatalog;
    return fullCatalog.filter((item) => item.name.toLowerCase().includes(q));
  }, [searchFilter, fullCatalog]);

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

  const calDiff = targets.targetCalories - totals.kcal;
  const calPct = Math.min(100, Math.round((totals.kcal / Math.max(1, targets.targetCalories)) * 100));

  const water = Number(dayData.water) || 0;
  const waterPct = Math.min(100, Math.round((water / Math.max(1, targets.waterTarget)) * 100));
  const waterRem = Math.max(0, targets.waterTarget - water);

  const handleSelectCatalog = (id: string) => {
    setActiveAiFood(null);
    setSelectedCatalogId(id);
    const found = fullCatalog.find((i) => i.id === id);
    if (found) {
      setQuantity(String(found.unit === 'un' ? found.quick[0] || 1 : found.quick[1] || 100));
    }
  };

  const handleSearchFilterChange = (val: string) => {
    setActiveAiFood(null);
    setSearchFilter(val);
    const q = val.toLowerCase().trim();
    const firstMatch = fullCatalog.find((item) => item.name.toLowerCase().includes(q));
    if (firstMatch) {
      setSelectedCatalogId(firstMatch.id);
      setQuantity(String(firstMatch.unit === 'un' ? firstMatch.quick[0] || 1 : firstMatch.quick[1] || 100));
    }
  };

  const handleToggleCustomMode = () => {
    const next = !isCustomMode;
    setIsCustomMode(next);
    setActiveAiFood(null);
    setQuantity(next && customUnitType === 'un' ? '1' : '100');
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

    setIsCustomMode(false);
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
      setSelectedCatalogId(savedId);
    } else {
      setActiveAiFood(result.item);
    }
    setQuantity(String(result.defaultQuantity));
    setAiStatus({ message: result.statusMessage, type: result.statusType });
    setAiSearching(false);
  };

  const handleAddFoodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!numericQty || numericQty <= 0) return;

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
    });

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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-6 border border-slate-800 flex flex-col justify-between">
          <div>
            <div className="mb-4">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-orange-400" />
                <span>Balanço Calórico Diário</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {targets.goalCfg.label} · Cálculo automático com base na TMB
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 my-4 text-center">
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
                <span className="text-xs text-slate-400 block font-medium">Meta Diária</span>
                <span className="text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                  {targets.targetCalories}
                </span>
                <span className="text-[11px] text-slate-500 block">kcal</span>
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
              <div className="w-full h-3.5 bg-slate-950 rounded-full overflow-hidden p-0.5 border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-300"
                  style={{ width: `${calPct}%` }}
                />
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
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-rose-500/10 border border-rose-500/20 p-3 rounded-2xl">
                <p className="text-[11px] font-medium text-slate-400">Proteínas</p>
                <p className="text-xs sm:text-sm font-bold text-white tabular-nums mt-0.5 truncate">
                  <span className="text-rose-400">{totals.prot}</span>/{targets.proteinGrams}g
                </p>
              </div>
              <div className="bg-amber-500/10 border border-amber-500/20 p-3 rounded-2xl">
                <p className="text-[11px] font-medium text-slate-400">Carboidratos</p>
                <p className="text-xs sm:text-sm font-bold text-white tabular-nums mt-0.5 truncate">
                  <span className="text-amber-400">{totals.carb}</span>/{targets.carbGrams}g
                </p>
              </div>
              <div className="bg-indigo-500/10 border border-indigo-500/20 p-3 rounded-2xl">
                <p className="text-[11px] font-medium text-slate-400">Gorduras</p>
                <p className="text-xs sm:text-sm font-bold text-white tabular-nums mt-0.5 truncate">
                  <span className="text-indigo-400">{totals.fat}</span>/{targets.fatGrams}g
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-gradient-to-br from-sky-950 via-slate-900 to-slate-900 border border-sky-500/30 text-white rounded-3xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Droplets className="w-5 h-5 text-sky-400" />
                <span>Hidratação Diária</span>
              </h2>
              <span className="text-xs font-bold text-sky-300 tabular-nums">{waterPct}%</span>
            </div>

            <div className="my-4 flex items-end justify-between gap-2">
              <div>
                <div className="flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                    {water}
                  </span>
                  <span className="text-sky-300 text-sm font-medium">/ {targets.waterTarget} ml</span>
                </div>
                <p className="text-xs text-sky-200/80 mt-1 tabular-nums">
                  {waterRem > 0
                    ? `Faltam ${waterRem} ml para sua meta diária`
                    : `Meta diária de ${targets.waterTarget} ml concluída!`}
                </p>
              </div>
              <button
                type="button"
                onClick={onResetWater}
                title="Zerar água de hoje"
                aria-label="Zerar água de hoje"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-slate-900/70 hover:bg-slate-800 border border-sky-500/25 rounded-xl transition text-sky-300"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full h-3 bg-slate-950/70 rounded-full overflow-hidden p-0.5 mb-5 border border-sky-500/20">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-cyan-300 rounded-full transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { ml: 200, label: 'Copo' },
                { ml: 300, label: 'Caneca' },
                { ml: 500, label: 'Garrafa' },
              ].map((btn) => (
                <button
                  key={btn.ml}
                  type="button"
                  onClick={() => onAddWater(btn.ml)}
                  className="bg-sky-500/15 hover:bg-sky-500/25 active:scale-95 border border-sky-400/25 rounded-2xl py-2.5 px-2 min-h-[48px] flex flex-col items-center justify-center transition"
                >
                  <span className="text-xs font-bold text-white tabular-nums">+{btn.ml} ml</span>
                  <span className="text-[10px] text-sky-300">{btn.label}</span>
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
                className="w-full bg-slate-950/60 placeholder-sky-200/40 text-white text-xs rounded-xl px-3 py-2 min-h-[44px] border border-sky-500/25 focus:outline-none focus:border-sky-400 tabular-nums"
              />
              <button
                type="submit"
                className="bg-sky-400 text-slate-950 hover:bg-sky-300 font-bold text-xs px-4 py-2 min-h-[44px] rounded-xl transition shrink-0 whitespace-nowrap"
              >
                Adicionar
              </button>
            </form>
          </div>

          <div className="mt-5 pt-4 border-t border-sky-500/20">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-bold text-white">Notificações & Lembretes</span>
              </div>
              <label className="inline-flex items-center cursor-pointer min-h-[44px] px-1">
                <input
                  type="checkbox"
                  aria-label="Ativar lembretes de água"
                  checked={reminder.enabled}
                  onChange={(e) => onToggleReminder(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-4.5 after:w-4.5 after:transition-all relative peer-checked:bg-emerald-500" />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Intervalo do lembrete"
                value={String(reminder.intervalMinutes)}
                onChange={(e) => onChangeReminderInterval(Number(e.target.value))}
                className="bg-slate-900/80 text-white text-xs rounded-xl px-2.5 py-2 min-h-[40px] border border-sky-500/25 focus:outline-none cursor-pointer"
              >
                <option value="15">A cada 15 min</option>
                <option value="30">A cada 30 min</option>
                <option value="45">A cada 45 min</option>
                <option value="60">A cada 1 hora</option>
                <option value="90">A cada 1h 30min</option>
                <option value="120">A cada 2 horas</option>
              </select>

              <button
                type="button"
                onClick={onRequestPushPermission}
                className="bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-xs font-semibold px-3 py-2 min-h-[40px] rounded-xl transition flex items-center gap-1 whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" /> Ativar Push
              </button>

              <button
                type="button"
                onClick={onTestReminder}
                className="bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/25 text-sky-200 text-xs font-semibold px-3 py-2 min-h-[40px] rounded-xl transition flex items-center gap-1.5 ml-auto whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5" /> Testar
              </button>
            </div>
            <p className="text-[11px] text-sky-200/75 mt-1.5">
              {reminder.enabled
                ? `Lembretes ativos a cada ${reminder.intervalMinutes} min.`
                : 'Lembretes desativados no momento.'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-slate-900 rounded-3xl p-6 border border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-400" />
              <span>Registrar Alimento</span>
            </h3>
            <span className="text-xs font-medium text-emerald-400">Cálculo automático</span>
          </div>

          <form onSubmit={handleAddFoodSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">1. Qual refeição?</label>
              <select
                value={mealCategory}
                onChange={(e) => setMealCategory(e.target.value as MealCategory)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {MEAL_CATEGORIES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-300">2. Escolha o alimento</label>
                <button
                  type="button"
                  onClick={handleToggleCustomMode}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 min-h-[32px]"
                >
                  {isCustomMode ? '← Banco de alimentos' : '+ Alimento manual'}
                </button>
              </div>

              {!isCustomMode ? (
                <div className="space-y-2">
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
                  <select
                    value={activeTemplate.id}
                    onChange={(e) => handleSelectCatalog(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-medium text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    {filteredCatalog.length === 0 ? (
                      <option value="">Nenhum alimento encontrado no filtro</option>
                    ) : (
                      filteredCatalog.map((item) => {
                        const unitSuffix =
                          item.unit === 'un' ? 'por un.' : item.unit === 'ml' ? 'a cada 100ml' : 'a cada 100g';
                        return (
                          <option key={item.id} value={item.id}>
                            {item.name} ({item.calPer100} kcal {unitSuffix})
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
              ) : (
                <div className="space-y-2.5 bg-slate-950/70 p-3 rounded-2xl border border-slate-800 mt-1">
                  <input
                    type="text"
                    value={customFoodName}
                    onChange={(e) => setCustomFoodName(e.target.value)}
                    placeholder="Nome do alimento (ex: Bolo de cenoura)"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">Kcal a cada 100g/un</label>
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
                      <select
                        value={customUnitType}
                        onChange={(e) => {
                          const u = e.target.value as FoodUnit;
                          setCustomUnitType(u);
                          setQuantity(u === 'un' ? '1' : '100');
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 min-h-[40px] text-xs text-white outline-none"
                      >
                        <option value="g">Por 100 gramas (g)</option>
                        <option value="un">Por 1 unidade</option>
                        <option value="ml">Por 100 ml</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-3 bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Busca de Alimentos & Receitas
                  </span>
                  <span className="text-[11px] text-slate-400">Média automática</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Pesquise alimentos ou receitas na internet com cálculo de média nutricional e salvamento na lista.
                </p>
                <div className="flex gap-2">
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
                    placeholder="Ex: torta de frango, strogonoff, bolo de fubá..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[44px] text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                  <button
                    type="button"
                    disabled={aiSearching}
                    onClick={handleAiSearch}
                    className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-3.5 py-2 min-h-[44px] rounded-xl transition shrink-0 flex items-center gap-1.5 whitespace-nowrap"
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
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-slate-300">{qtyUnitLabel}</label>
                <div className="flex gap-1">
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
              <input
                type="number"
                required
                min={1}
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
                  <span className="text-indigo-400">Gord: {previewFat}g</span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-2xl font-black text-emerald-400 tabular-nums">{previewKcal}</span>
                <span className="text-xs font-bold text-emerald-500 block leading-none">kcal</span>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
            >
              <PlusCircle className="w-4 h-4" /> Adicionar Alimento à Refeição
            </button>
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
            {dayData.foods.length > 0 && (
              <button
                type="button"
                onClick={onRequestClearTodayFoods}
                className="text-xs text-rose-400 hover:text-rose-300 font-semibold bg-rose-500/10 border border-rose-500/20 px-3 py-2 min-h-[40px] rounded-xl transition"
              >
                Limpar Dia
              </button>
            )}
          </div>

          {dayData.foods.length === 0 ? (
            <div className="text-center py-10 px-4 bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl">
              <p className="text-sm font-semibold text-slate-300">Nenhum alimento registrado neste dia</p>
              <p className="text-xs text-slate-500 mt-1">
                Use o formulário ao lado ou a Busca Nutricional para adicionar alimentos.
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
                    <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                      <span className="text-xs font-bold text-emerald-400">{mealName}</span>
                      <span className="text-xs font-bold text-slate-300 tabular-nums">{mealKcal} kcal</span>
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
                                {qtyLabel} · P: {item.protein}g · C: {item.carbs}g · G: {item.fat}g
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                                {item.calories} kcal
                              </span>
                              <button
                                type="button"
                                onClick={() => onRemoveFood(item.id)}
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
    </section>
  );
};
