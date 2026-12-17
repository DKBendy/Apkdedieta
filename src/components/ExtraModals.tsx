import React, { useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Flame,
  ListRestart,
  Plus,
  ShoppingBasket,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { MEAL_CATEGORIES } from '../data/foods';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import type {
  FoodCatalogItem,
  LoggedFoodItem,
  MealCategory,
  ShoppingCategory,
  ShoppingListItem,
} from '../types/nutriflow';
import {
  categorizeShoppingName,
  computeMacroCompletionSuggestions,
  normalizeSearchText,
  type SmartComboSuggestion,
  type SmartFoodSuggestion,
} from '../utils/calculations';
import { ThemedSelect } from './ThemedPickers';

interface SmartMacroSuggestionsModalProps {
  open: boolean;
  defaultMeal: MealCategory;
  remKcal: number;
  remProt: number;
  remCarb: number;
  remFat: number;
  catalog: FoodCatalogItem[];
  onClose: () => void;
  onAddItems: (items: LoggedFoodItem[]) => void;
}

export const SmartMacroSuggestionsModal: React.FC<SmartMacroSuggestionsModalProps> = ({
  open,
  defaultMeal,
  remKcal,
  remProt,
  remCarb,
  remFat,
  catalog,
  onClose,
  onAddItems,
}) => {
  const [targetMeal, setTargetMeal] = useState<MealCategory>(defaultMeal);

  useBodyScrollLock(open);

  const suggestions = useMemo(
    () =>
      computeMacroCompletionSuggestions(remKcal, remProt, remCarb, remFat, catalog),
    [remKcal, remProt, remCarb, remFat, catalog],
  );

  if (!open) return null;

  const toLoggedItem = (s: SmartFoodSuggestion, idx: number): LoggedFoodItem => ({
    id: `food_sug_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
    meal: targetMeal,
    name: s.name,
    quantity: s.quantity,
    unit: s.unit,
    calories: s.calories,
    protein: s.protein,
    carbs: s.carbs,
    fat: s.fat,
  });

  const handleAddSingle = (item: SmartFoodSuggestion) => {
    onAddItems([toLoggedItem(item, 0)]);
  };

  const handleAddCombo = (combo: SmartComboSuggestion) => {
    onAddItems(combo.items.map((item, idx) => toLoggedItem(item, idx)));
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-amber-500/15 text-amber-400 p-2 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Completar Minha Meta Hoje</h3>
              <p className="text-xs text-slate-400 leading-snug">{suggestions.headline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain touch-pan-y py-4 space-y-4 flex-1">
          <div className="grid grid-cols-4 gap-2 text-center bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5 tabular-nums">
            <div>
              <span className="text-[10px] text-slate-400 block">Calorias</span>
              <span className="text-xs font-extrabold text-emerald-400">
                {remKcal >= 0 ? `${Math.round(remKcal)} kcal` : `+${Math.abs(Math.round(remKcal))}`}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Proteína</span>
              <span className="text-xs font-extrabold text-rose-400">
                {remProt > 0 ? `${Math.round(remProt)}g` : 'Batida'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Carbo</span>
              <span className="text-xs font-extrabold text-amber-400">
                {remCarb > 0 ? `${Math.round(remCarb)}g` : 'Batida'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block">Gordura</span>
              <span className="text-xs font-extrabold text-teal-400">
                {remFat > 0 ? `${Math.round(remFat)}g` : 'Batida'}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Lançar sugestão em qual refeição?
            </label>
            <ThemedSelect
              title="Escolher Refeição"
              ariaLabel="Refeição de destino"
              value={targetMeal}
              onChange={(val) => setTargetMeal(val as MealCategory)}
              options={MEAL_CATEGORIES.map((m) => ({ value: m.value, label: m.label }))}
              className="bg-slate-950 border-slate-800 px-3 py-2 min-h-[42px] text-xs"
            />
          </div>

          {suggestions.combos.length > 0 && (
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" /> Combinações Prontas (1 clique)
              </span>
              {suggestions.combos.map((combo) => (
                <div
                  key={combo.id}
                  className="bg-slate-950/75 border border-emerald-500/30 rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-white">{combo.title}</p>
                      <p className="text-[11px] text-slate-400">{combo.subtitle}</p>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-400 tabular-nums shrink-0">
                      {combo.totalCalories} kcal
                    </span>
                  </div>
                  <div className="space-y-1">
                    {combo.items.map((item, idx) => (
                      <p key={idx} className="text-[11px] text-slate-300 tabular-nums">
                        • {item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`}{' '}
                        de {item.name} ({item.calories} kcal · P: {item.protein}g)
                      </p>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Total: P {combo.totalProtein}g · C {combo.totalCarbs}g · G {combo.totalFat}g
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddCombo(combo)}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-3 py-2 min-h-[36px] rounded-xl transition flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Lançar Combo
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-300 block">
              Alimentos Avulsos Ideais Agora
            </span>
            {suggestions.singles.map((item) => (
              <div
                key={`${item.id}-${item.quantity}`}
                className="flex items-center justify-between gap-3 bg-slate-950/80 border border-slate-800 rounded-2xl px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-bold text-white truncate">{item.name}</p>
                    <span className="text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-md">
                      {item.reasonTag}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    Sugestão:{' '}
                    <strong className="text-slate-200">
                      {item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`}
                    </strong>{' '}
                    · {item.calories} kcal · P: {item.protein}g · C: {item.carbs}g · G: {item.fat}g
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddSingle(item)}
                  className="bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-xs px-3 py-2 min-h-[38px] rounded-xl transition flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Usar
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface RecipeIngredientDraft {
  uid: string;
  food: FoodCatalogItem;
  quantity: number;
}

interface RecipeBuilderModalProps {
  open: boolean;
  catalog: FoodCatalogItem[];
  defaultMeal: MealCategory;
  onClose: () => void;
  onSaveRecipeFood: (food: FoodCatalogItem) => string;
  onLogPortionNow?: (item: LoggedFoodItem) => void;
}

export const RecipeBuilderModal: React.FC<RecipeBuilderModalProps> = ({
  open,
  catalog,
  defaultMeal,
  onClose,
  onSaveRecipeFood,
  onLogPortionNow,
}) => {
  const [recipeName, setRecipeName] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredientDraft[]>([]);
  const [pickedFoodId, setPickedFoodId] = useState(catalog[0]?.id || '');
  const [pickedQty, setPickedQty] = useState('100');
  const [yieldMode, setYieldMode] = useState<'portions' | 'grams'>('portions');
  const [portionsCount, setPortionsCount] = useState('4');
  const [finalWeightGrams, setFinalWeightGrams] = useState('');
  const [logImmediately, setLogImmediately] = useState(true);
  const [targetMeal, setTargetMeal] = useState<MealCategory>(defaultMeal);

  useBodyScrollLock(open);

  const pickedFood = useMemo(
    () => catalog.find((c) => c.id === pickedFoodId) || catalog[0],
    [catalog, pickedFoodId],
  );

  const totals = useMemo(() => {
    let kcal = 0;
    let prot = 0;
    let carb = 0;
    let fat = 0;
    let estGrams = 0;
    for (const ing of ingredients) {
      const factor = ing.food.unit === 'un' ? ing.quantity : ing.quantity / 100;
      kcal += ing.food.calPer100 * factor;
      prot += ing.food.protPer100 * factor;
      carb += ing.food.carbPer100 * factor;
      fat += ing.food.fatPer100 * factor;
      estGrams += ing.food.unit === 'un' ? ing.quantity * 60 : ing.quantity;
    }
    return {
      kcal: Math.round(kcal),
      prot: Math.round(prot * 10) / 10,
      carb: Math.round(carb * 10) / 10,
      fat: Math.round(fat * 10) / 10,
      estGrams: Math.max(100, Math.round(estGrams)),
    };
  }, [ingredients]);

  const effectivePortions = Math.max(1, Math.round(Number(portionsCount) || 1));
  const effectiveFinalGrams = Math.max(
    50,
    Math.round(Number(finalWeightGrams) || totals.estGrams || 100),
  );

  const perBaseNutrition = useMemo(() => {
    if (yieldMode === 'portions') {
      return {
        calPer100: Math.round(totals.kcal / effectivePortions),
        protPer100: Math.round((totals.prot / effectivePortions) * 10) / 10,
        carbPer100: Math.round((totals.carb / effectivePortions) * 10) / 10,
        fatPer100: Math.round((totals.fat / effectivePortions) * 10) / 10,
      };
    }
    const ratio = 100 / effectiveFinalGrams;
    return {
      calPer100: Math.round(totals.kcal * ratio),
      protPer100: Math.round(totals.prot * ratio * 10) / 10,
      carbPer100: Math.round(totals.carb * ratio * 10) / 10,
      fatPer100: Math.round(totals.fat * ratio * 10) / 10,
    };
  }, [yieldMode, totals, effectivePortions, effectiveFinalGrams]);

  if (!open) return null;

  const handleAddIngredient = () => {
    if (!pickedFood) return;
    const qty = Math.max(0.5, Number(pickedQty) || 0);
    if (!qty) return;
    setIngredients((prev) => [
      ...prev,
      {
        uid: `ing_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        food: pickedFood,
        quantity: qty,
      },
    ]);
  };

  const handleSaveRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = recipeName.trim();
    if (!cleanName || ingredients.length === 0) return;

    const unit = yieldMode === 'portions' ? 'un' : 'g';
    const newFood: FoodCatalogItem = {
      id: `recipe_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName.slice(0, 110),
      unit,
      step: unit === 'un' ? 1 : 50,
      quick: unit === 'un' ? [1, 2, 3] : [80, 120, 180, 250],
      calPer100: Math.min(2000, Math.max(0, perBaseNutrition.calPer100)),
      protPer100: Math.min(500, Math.max(0, perBaseNutrition.protPer100)),
      carbPer100: Math.min(500, Math.max(0, perBaseNutrition.carbPer100)),
      fatPer100: Math.min(500, Math.max(0, perBaseNutrition.fatPer100)),
      keywords: ['receita', 'caseiro'],
    };

    onSaveRecipeFood(newFood);

    if (logImmediately && onLogPortionNow) {
      const logQty = unit === 'un' ? 1 : 100;
      const factor = unit === 'un' ? 1 : 1;
      onLogPortionNow({
        id: `food_rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        meal: targetMeal,
        name: newFood.name,
        quantity: logQty,
        unit,
        calories: Math.round(newFood.calPer100 * factor),
        protein: Math.round(newFood.protPer100 * factor * 10) / 10,
        carbs: Math.round(newFood.carbPer100 * factor * 10) / 10,
        fat: Math.round(newFood.fatPer100 * factor * 10) / 10,
      });
    }

    setRecipeName('');
    setIngredients([]);
    setFinalWeightGrams('');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500/15 text-emerald-400 p-2 rounded-xl">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Criador de Receitas / Prato Caseiro</h3>
              <p className="text-xs text-slate-400">
                Some ingredientes da panela, divida por porções e salve nos seus alimentos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveRecipe} className="overflow-y-auto overscroll-contain touch-pan-y py-4 space-y-4 flex-1">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              1. Nome da receita ou prato caseiro
            </label>
            <input
              type="text"
              required
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
              placeholder="Ex: Panqueca de frango da semana, Bolo fit de banana..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-xs text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <label className="block text-xs font-bold text-slate-200">
              2. Adicione os ingredientes usados na receita
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <div className="sm:col-span-7">
                <ThemedSelect
                  title="Escolher Ingrediente"
                  searchable
                  searchPlaceholder="Buscar ingrediente..."
                  ariaLabel="Ingrediente da receita"
                  value={pickedFood?.id || ''}
                  onChange={(id) => {
                    setPickedFoodId(id);
                    const found = catalog.find((c) => c.id === id);
                    if (found) {
                      setPickedQty(String(found.unit === 'un' ? 2 : 100));
                    }
                  }}
                  options={catalog.map((c) => ({
                    value: c.id,
                    label: c.name,
                    badge: `${c.calPer100} kcal`,
                  }))}
                  className="bg-slate-900 border-slate-700 px-3 py-2 min-h-[42px] text-xs"
                />
              </div>
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <input
                  type="number"
                  step="any"
                  min={0.5}
                  max={5000}
                  value={pickedQty}
                  onChange={(e) => setPickedQty(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[42px] text-xs font-bold text-white tabular-nums outline-none"
                />
                <span className="text-xs font-bold text-slate-400 shrink-0">
                  {pickedFood?.unit || 'g'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddIngredient}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-3 py-2 min-h-[42px] rounded-xl transition flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Incluir
                </button>
              </div>
            </div>

            {ingredients.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-3">
                Nenhum ingrediente adicionado ainda. Escolha acima e clique em Incluir.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                {ingredients.map((ing) => {
                  const factor = ing.food.unit === 'un' ? ing.quantity : ing.quantity / 100;
                  const kcal = Math.round(ing.food.calPer100 * factor);
                  return (
                    <div
                      key={ing.uid}
                      className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{ing.food.name}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {ing.quantity}
                          {ing.food.unit === 'un' ? ' un.' : ing.food.unit} · {kcal} kcal
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setIngredients((prev) => prev.filter((item) => item.uid !== ing.uid))
                        }
                        aria-label={`Remover ${ing.food.name}`}
                        className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <label className="block text-xs font-bold text-slate-200">
                3. Rendimento da receita
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setYieldMode('portions')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                    yieldMode === 'portions'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Porções / Fatias
                </button>
                <button
                  type="button"
                  onClick={() => setYieldMode('grams')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                    yieldMode === 'grams'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Por 100g prontos
                </button>
              </div>
              {yieldMode === 'portions' ? (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Rende quantas porções iguais?
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={portionsCount}
                    onChange={(e) => setPortionsCount(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[40px] text-xs font-bold text-white tabular-nums outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Peso total pronto em gramas (estimado: {totals.estGrams}g)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={10000}
                    value={finalWeightGrams}
                    onChange={(e) => setFinalWeightGrams(e.target.value)}
                    placeholder={String(totals.estGrams)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[40px] text-xs font-bold text-white tabular-nums outline-none"
                  />
                </div>
              )}
            </div>

            <div className="bg-slate-950/75 border border-emerald-500/30 rounded-2xl p-3.5 flex flex-col justify-between space-y-2">
              <div>
                <span className="text-[11px] font-bold text-emerald-400 block">
                  {yieldMode === 'portions' ? 'Valores por 1 porção / fatia' : 'Valores por 100g prontos'}
                </span>
                <p className="text-2xl font-black text-white tabular-nums mt-0.5">
                  {perBaseNutrition.calPer100}{' '}
                  <span className="text-xs font-bold text-emerald-400">kcal</span>
                </p>
                <p className="text-[11px] text-slate-300 tabular-nums mt-1">
                  P: {perBaseNutrition.protPer100}g · C: {perBaseNutrition.carbPer100}g · G:{' '}
                  {perBaseNutrition.fatPer100}g
                </p>
              </div>
              <p className="text-[10px] text-slate-500 tabular-nums border-t border-slate-800 pt-2">
                Panela inteira: {totals.kcal} kcal ({ingredients.length} ingredientes)
              </p>
            </div>
          </div>

          {onLogPortionNow && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3 space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={logImmediately}
                  onChange={(e) => setLogImmediately(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-emerald-500"
                />
                <span>
                  Já registrar {yieldMode === 'portions' ? '1 porção' : '100g'} agora nas refeições de hoje
                </span>
              </label>
              {logImmediately && (
                <ThemedSelect
                  title="Escolher Refeição"
                  ariaLabel="Refeição para lançar receita"
                  value={targetMeal}
                  onChange={(val) => setTargetMeal(val as MealCategory)}
                  options={MEAL_CATEGORIES.map((m) => ({ value: m.value, label: m.label }))}
                  className="bg-slate-900 border-slate-700 px-3 py-2 min-h-[38px] text-xs"
                />
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!recipeName.trim() || ingredients.length === 0}
            className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm py-3 min-h-[46px] rounded-xl transition flex items-center justify-center gap-2"
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Salvar Receita nos Meus Alimentos</span>
          </button>
        </form>
      </div>
    </div>
  );
};

interface ShoppingListModalProps {
  open: boolean;
  items: ShoppingListItem[];
  onClose: () => void;
  onGenerateAuto: () => void;
  onToggleItem: (id: string) => void;
  onAddManualItem: (name: string, quantityHint: string, category: ShoppingCategory) => void;
  onDeleteItem: (id: string) => void;
  onClearChecked: () => void;
}

const SHOPPING_CAT_LABELS: Record<ShoppingCategory, string> = {
  proteinas: 'Carnes, Frango e Ovos',
  carbos: 'Arroz, Pães e Grãos',
  frutas_legumes: 'Frutas, Salada e Legumes',
  laticinios: 'Leite, Queijos e Iogurtes',
  outros: 'Outros Itens',
};

export const ShoppingListModal: React.FC<ShoppingListModalProps> = ({
  open,
  items,
  onClose,
  onGenerateAuto,
  onToggleItem,
  onAddManualItem,
  onDeleteItem,
  onClearChecked,
}) => {
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('');

  useBodyScrollLock(open);

  const grouped = useMemo(() => {
    const order: ShoppingCategory[] = [
      'proteinas',
      'carbos',
      'frutas_legumes',
      'laticinios',
      'outros',
    ];
    return order
      .map((cat) => ({
        category: cat,
        label: SHOPPING_CAT_LABELS[cat],
        list: items.filter((i) => i.category === cat),
      }))
      .filter((g) => g.list.length > 0);
  }, [items]);

  if (!open) return null;

  const checkedCount = items.filter((i) => i.checked).length;

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const duplicate = items.some(
      (i) => normalizeSearchText(i.name) === normalizeSearchText(clean),
    );
    if (duplicate) {
      setNewName('');
      setNewQty('');
      return;
    }
    onAddManualItem(clean, newQty.trim(), categorizeShoppingName(clean));
    setNewName('');
    setNewQty('');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-sky-500/15 text-sky-400 p-2 rounded-xl">
              <ShoppingBasket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Lista de Compras Automática</h3>
              <p className="text-xs text-slate-400">
                Gerada pelos alimentos mais frequentes nos seus dias e favoritos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain touch-pan-y py-4 space-y-4 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onGenerateAuto}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-3.5 py-2.5 min-h-[40px] rounded-xl transition flex items-center gap-1.5"
            >
              <ListRestart className="w-4 h-4" />
              <span>{items.length > 0 ? 'Atualizar com meu histórico' : 'Gerar lista da semana'}</span>
            </button>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={onClearChecked}
                className="text-xs font-bold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 px-3 py-2 min-h-[40px] rounded-xl transition"
              >
                Remover marcados ({checkedCount})
              </button>
            )}
          </div>

          <form onSubmit={handleAddManual} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Adicionar item avulso (ex: Café em pó)..."
              className="sm:col-span-6 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 min-h-[42px] text-xs text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-sky-500"
            />
            <input
              type="text"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              placeholder="Qtd (ex: 500g, 2 un)"
              className="sm:col-span-3 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 min-h-[42px] text-xs text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              className="sm:col-span-3 bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs px-3 py-2 min-h-[42px] rounded-xl transition flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Incluir
            </button>
          </form>

          {items.length === 0 ? (
            <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl p-6 text-center space-y-2">
              <p className="text-xs font-bold text-slate-300">Sua lista ainda está vazia</p>
              <p className="text-[11px] text-slate-500">
                Toque em &quot;Gerar lista da semana&quot; acima para criar automaticamente com base no que você mais consome.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {grouped.map((group) => (
                <div key={group.category} className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    {group.label}
                  </span>
                  <div className="space-y-1.5">
                    {group.list.map((item) => (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 border transition ${
                          item.checked
                            ? 'bg-emerald-500/10 border-emerald-500/30 opacity-75'
                            : 'bg-slate-950/80 border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleItem(item.id)}
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1 min-h-[34px]"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                              item.checked
                                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                : 'bg-slate-900 border-slate-700 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span
                            className={`text-xs font-bold truncate ${
                              item.checked ? 'text-emerald-200 line-through' : 'text-white'
                            }`}
                          >
                            {item.name}
                          </span>
                          {item.quantityHint && (
                            <span className="text-[11px] font-semibold text-sky-300 shrink-0 tabular-nums">
                              {item.quantityHint}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          aria-label={`Remover ${item.name}`}
                          className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
