import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Plus, Sparkles, X } from 'lucide-react';
import { MEAL_CATEGORIES } from '../data/foods';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import type { FoodCatalogItem, LoggedFoodItem, MealCategory } from '../types/nutriflow';
import {
  computeMacroCompletionSuggestions,
  type PendingWheySummary,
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
  pendingWhey?: PendingWheySummary;
  catalog: FoodCatalogItem[];
  onClose: () => void;
  onAddItems: (items: LoggedFoodItem[]) => void;
}

const formatMacroPtBR = (val: number): string => {
  const rounded = Math.round(val * 10) / 10;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString('pt-BR')
    : rounded.toFixed(1).replace('.', ',');
};

export const SmartMacroSuggestionsModal: React.FC<SmartMacroSuggestionsModalProps> = ({
  open,
  defaultMeal,
  remKcal,
  remProt,
  remCarb,
  remFat,
  pendingWhey,
  catalog,
  onClose,
  onAddItems,
}) => {
  const [targetMeal, setTargetMeal] = useState<MealCategory>(defaultMeal);

  useEffect(() => {
    if (open) {
      setTargetMeal(defaultMeal);
    }
  }, [open, defaultMeal]);

  useBodyScrollLock(open);

  const suggestions = useMemo(
    () =>
      computeMacroCompletionSuggestions(
        remKcal,
        remProt,
        remCarb,
        remFat,
        catalog,
        pendingWhey,
      ),
    [remKcal, remProt, remCarb, remFat, catalog, pendingWhey],
  );

  if (!open) return null;

  const { adjusted, honestRemainingNote } = suggestions;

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
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="smart-macro-modal-title"
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-4 sm:p-6 shadow-2xl flex flex-col max-h-[90vh] my-auto min-w-0"
      >
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-amber-500/15 text-amber-400 p-2 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="smart-macro-modal-title" className="text-base font-extrabold text-white">Completar Minha Meta Hoje</h3>
              <p className="text-xs text-slate-300 leading-snug">{suggestions.headline}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar sugestões de meta"
            className="text-slate-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain touch-pan-y py-4 space-y-4 flex-1 min-w-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-slate-950/70 border border-slate-800 rounded-2xl p-3 tabular-nums">
            <div>
              <span className="text-[11px] text-slate-400 block">Calorias</span>
              <span className="text-xs font-extrabold text-emerald-400">
                {adjusted.remKcal >= 0
                  ? `${Math.round(adjusted.remKcal).toLocaleString('pt-BR')} kcal`
                  : `+${Math.abs(Math.round(adjusted.remKcal)).toLocaleString('pt-BR')} kcal`}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block">Proteína</span>
              <span
                className={`text-xs font-extrabold ${
                  adjusted.remProt > 0 ? 'text-fuchsia-300' : 'text-emerald-300'
                }`}
              >
                {adjusted.remProt > 0 ? `${formatMacroPtBR(adjusted.remProt)} g` : 'Alcançada'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block">Carbo</span>
              <span className="text-xs font-extrabold text-amber-400">
                {adjusted.remCarb > 0 ? `${formatMacroPtBR(adjusted.remCarb)} g` : 'Alcançada'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block">Gordura</span>
              <span className="text-xs font-extrabold text-teal-400">
                {adjusted.remFat > 0 ? `${formatMacroPtBR(adjusted.remFat)} g` : 'Alcançada'}
              </span>
            </div>
          </div>

          {adjusted.wheyDeductionNotice && (
            <div
              data-testid="modal-whey-deduction-notice"
              className="rounded-2xl px-3.5 py-2.5 bg-fuchsia-500/10 border border-fuchsia-400/30 text-xs font-medium text-fuchsia-200 leading-snug tabular-nums"
            >
              {adjusted.wheyDeductionNotice}
            </div>
          )}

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
              className="bg-slate-950 border-slate-800 px-3 py-2 min-h-[44px] text-xs"
            />
          </div>

          {suggestions.combos.length > 0 && (
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" /> Sugestões de Refeição (1 clique)
              </span>
              {suggestions.combos.map((combo) => (
                <div
                  key={combo.id}
                  className="bg-slate-950/75 border border-emerald-500/30 rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white">{combo.title}</p>
                      <p className="text-[11px] text-slate-400">{combo.subtitle}</p>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-400 tabular-nums shrink-0">
                      {combo.totalCalories.toLocaleString('pt-BR')} kcal
                    </span>
                  </div>
                  <div className="space-y-1">
                    {combo.items.map((item, idx) => (
                      <p key={idx} className="text-[11px] text-slate-300 tabular-nums leading-snug">
                        • {item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`}{' '}
                        de {item.name} ({item.calories} kcal · P: {formatMacroPtBR(item.protein)}g)
                      </p>
                    ))}
                  </div>
                  {!combo.remainingAfter.covered ? (
                    <p className="text-[11px] text-slate-400 tabular-nums leading-snug">
                      Após este combo ainda faltariam ~{combo.remainingAfter.kcal.toLocaleString('pt-BR')} kcal e{' '}
                      {formatMacroPtBR(combo.remainingAfter.protein)} g de proteína.
                    </p>
                  ) : (
                    <p className="text-[11px] text-emerald-300/90 tabular-nums leading-snug">
                      Praticamente fecha o restante de hoje ✓
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Total: P {formatMacroPtBR(combo.totalProtein)}g · C {formatMacroPtBR(combo.totalCarbs)}g · G{' '}
                      {formatMacroPtBR(combo.totalFat)}g
                    </span>
                    <button
                      type="button"
                      aria-label={`Lançar ${combo.title} em ${targetMeal}`}
                      onClick={() => handleAddCombo(combo)}
                      className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-3.5 py-2 min-h-[44px] rounded-xl transition flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      <Plus className="w-3.5 h-3.5" /> Lançar Refeição
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <span className="text-xs font-bold text-slate-300 block">
              Porções Realistas por Alimento
            </span>
            {suggestions.singles.map((item) => {
              const qtyLabel =
                item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`;
              return (
                <div
                  key={`${item.id}-${item.quantity}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-950/80 border border-slate-800 rounded-2xl px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-white leading-snug">{item.name}</p>
                      <span className="text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-md">
                        {item.reasonTag}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 tabular-nums mt-1 leading-snug">
                      Porção: <strong className="text-white">{qtyLabel}</strong> · {item.calories} kcal · P:{' '}
                      {formatMacroPtBR(item.protein)}g · C: {formatMacroPtBR(item.carbs)}g · G:{' '}
                      {formatMacroPtBR(item.fat)}g
                    </p>
                    {!item.remainingAfter.covered && (
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5 leading-snug">
                        Após este item: faltariam ~{item.remainingAfter.kcal.toLocaleString('pt-BR')} kcal e{' '}
                        {formatMacroPtBR(item.remainingAfter.protein)} g de proteína.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Usar ${qtyLabel} de ${item.name} em ${targetMeal}`}
                    onClick={() => handleAddSingle(item)}
                    className="w-full sm:w-auto justify-center bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-xs px-3.5 py-2 min-h-[44px] rounded-xl transition flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <Plus className="w-3.5 h-3.5" /> Usar
                  </button>
                </div>
              );
            })}
          </div>

          {honestRemainingNote && (
            <div
              data-testid="modal-honest-remaining-note"
              className="rounded-2xl px-3.5 py-3 bg-slate-950/90 border border-slate-800 text-xs text-slate-300 leading-relaxed tabular-nums"
            >
              {honestRemainingNote}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
