import React, { useMemo, useState } from 'react';
import { Flame, Plus, Sparkles, X } from 'lucide-react';
import { MEAL_CATEGORIES } from '../data/foods';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import type { FoodCatalogItem, LoggedFoodItem, MealCategory } from '../types/nutriflow';
import {
  computeMacroCompletionSuggestions,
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
                      className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-3 py-2 min-h-[36px] rounded-xl transition flex items-center gap-1 shrink-0"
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
