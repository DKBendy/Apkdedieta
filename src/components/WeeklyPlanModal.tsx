import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarPlus,
  CopyPlus,
  Plus,
  Search,
  ShoppingBasket,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { MEAL_CATEGORIES } from '../data/foods';
import type {
  FoodCatalogItem,
  LoggedFoodItem,
  MealCategory,
  WeekdayIndex,
  WeeklyPlanItem,
} from '../types/nutriflow';
import {
  WEEKDAY_ORDER_BR,
  formatDateBR,
  getWeekdayIndexFromISO,
  normalizeSearchText,
} from '../utils/calculations';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { ThemedSelect } from './ThemedPickers';

interface WeeklyPlanModalProps {
  open: boolean;
  selectedDate: string;
  selectedDayFoods: LoggedFoodItem[];
  weeklyPlan: WeeklyPlanItem[];
  catalog: FoodCatalogItem[];
  onAddWeeklyItem: (item: Omit<WeeklyPlanItem, 'id'>) => void;
  onRemoveWeeklyItem: (id: string) => void;
  onCopyDayFoodsToWeekday: (dayOfWeek: WeekdayIndex, foods: LoggedFoodItem[]) => void;
  onApplyWeekdayToSelectedDate: (dayOfWeek: WeekdayIndex) => void;
  onGenerateShoppingFromPlan: () => void;
  onClose: () => void;
}

export const WeeklyPlanModal: React.FC<WeeklyPlanModalProps> = ({
  open,
  selectedDate,
  selectedDayFoods,
  weeklyPlan,
  catalog,
  onAddWeeklyItem,
  onRemoveWeeklyItem,
  onCopyDayFoodsToWeekday,
  onApplyWeekdayToSelectedDate,
  onGenerateShoppingFromPlan,
  onClose,
}) => {
  const [activeWeekday, setActiveWeekday] = useState<WeekdayIndex>(() =>
    getWeekdayIndexFromISO(selectedDate),
  );
  const [mealSlot, setMealSlot] = useState<MealCategory>('Almoço');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFoodId, setSelectedFoodId] = useState(() => catalog[0]?.id || '');
  const [qtyInput, setQtyInput] = useState('100');

  useBodyScrollLock(open);

  const filteredCatalog = useMemo(() => {
    const q = normalizeSearchText(searchTerm);
    if (!q) return catalog.slice(0, 60);
    return catalog.filter((c) => normalizeSearchText(c.name).includes(q)).slice(0, 60);
  }, [catalog, searchTerm]);

  const activeFood = useMemo(
    () =>
      filteredCatalog.find((f) => f.id === selectedFoodId) ||
      filteredCatalog[0] ||
      catalog[0],
    [filteredCatalog, selectedFoodId, catalog],
  );

  const dayItems = useMemo(
    () => weeklyPlan.filter((item) => item.dayOfWeek === activeWeekday),
    [weeklyPlan, activeWeekday],
  );

  const dayTotals = useMemo(() => {
    let kcal = 0;
    let prot = 0;
    for (const i of dayItems) {
      kcal += Number(i.calories) || 0;
      prot += Number(i.protein) || 0;
    }
    return { kcal: Math.round(kcal), prot: Math.round(prot * 10) / 10 };
  }, [dayItems]);

  if (!open) return null;

  const weekdayMeta = WEEKDAY_ORDER_BR.find((w) => w.index === activeWeekday) || WEEKDAY_ORDER_BR[0];

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFood) return;
    const qty = Math.max(0.5, Math.min(3000, Number(qtyInput) || 100));
    const factor = activeFood.unit === 'un' ? qty : qty / 100;
    onAddWeeklyItem({
      dayOfWeek: activeWeekday,
      meal: mealSlot,
      name: activeFood.name,
      quantity: qty,
      unit: activeFood.unit,
      calories: Math.round(activeFood.calPer100 * factor),
      protein: Math.round(activeFood.protPer100 * factor * 10) / 10,
      carbs: Math.round(activeFood.carbPer100 * factor * 10) / 10,
      fat: Math.round(activeFood.fatPer100 * factor * 10) / 10,
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500/15 text-emerald-400 p-2 rounded-xl border border-emerald-500/30">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Cardápio da Semana</h3>
              <p className="text-xs text-slate-400">
                Planeje de segunda a domingo e lance o cardápio inteiro com 1 toque.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar cardápio semanal"
            className="text-slate-400 hover:text-white min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-4 py-4 pr-1">
          {/* Seletor Seg - Dom */}
          <div className="grid grid-cols-7 gap-1 bg-slate-950 p-1 rounded-2xl border border-slate-800">
            {WEEKDAY_ORDER_BR.map((d) => {
              const count = weeklyPlan.filter((i) => i.dayOfWeek === d.index).length;
              const active = activeWeekday === d.index;
              return (
                <button
                  key={d.index}
                  type="button"
                  onClick={() => setActiveWeekday(d.index)}
                  className={`py-2 px-1 min-h-[44px] rounded-xl text-center transition flex flex-col items-center justify-center ${
                    active
                      ? 'bg-emerald-500 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <span className="text-xs font-extrabold leading-none">{d.short}</span>
                  <span
                    className={`text-[10px] mt-1 tabular-nums leading-none ${
                      active ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    {count > 0 ? `${count} it.` : '—'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Ações rápidas do dia */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 border border-slate-800 rounded-2xl p-3">
            <div>
              <p className="text-xs font-extrabold text-white">{weekdayMeta.full}</p>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {dayItems.length} itens planejados · {dayTotals.kcal} kcal · {dayTotals.prot}g proteína
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selectedDayFoods.length > 0 && (
                <button
                  type="button"
                  onClick={() => onCopyDayFoodsToWeekday(activeWeekday, selectedDayFoods)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 px-3 py-2 min-h-[36px] rounded-xl transition"
                >
                  <CopyPlus className="w-3.5 h-3.5 text-sky-400" /> Salvar refeições de{' '}
                  {formatDateBR(selectedDate)}
                </button>
              )}
              {dayItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyWeekdayToSelectedDate(activeWeekday);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-2 min-h-[36px] rounded-xl transition"
                >
                  <CalendarCheck2 className="w-3.5 h-3.5" /> Lançar em {formatDateBR(selectedDate)}
                </button>
              )}
            </div>
          </div>

          {/* Adicionar item ao cardápio do dia */}
          <form onSubmit={handleAddItem} className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Refeição</label>
                <ThemedSelect
                  value={mealSlot}
                  onChange={(v) => setMealSlot(v as MealCategory)}
                  title="Selecionar Refeição"
                  searchable={false}
                  options={MEAL_CATEGORIES.map((m) => ({ value: m.value, label: m.label }))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Buscar no catálogo</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Ex: frango, arroz, ovo..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      const q = normalizeSearchText(e.target.value);
                      const first = catalog.find((c) => !q || normalizeSearchText(c.name).includes(q));
                      if (first) {
                        setSelectedFoodId(first.id);
                        setQtyInput(String(first.unit === 'un' ? first.quick[0] || 1 : first.quick[1] || 100));
                      }
                    }}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-3 py-2.5 min-h-[44px] text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Alimento</label>
                <ThemedSelect
                  value={activeFood?.id || ''}
                  onChange={(val) => {
                    setSelectedFoodId(val);
                    const found = catalog.find((f) => f.id === val);
                    if (found) {
                      setQtyInput(String(found.unit === 'un' ? found.quick[0] || 1 : found.quick[1] || 100));
                    }
                  }}
                  title="Escolher Alimento"
                  options={filteredCatalog.map((f) => ({
                    value: f.id,
                    label: f.name,
                    badge: `${f.calPer100} kcal/${f.unit === 'un' ? 'un' : '100' + f.unit}`,
                  }))}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Qtd ({activeFood?.unit || 'g'})
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={3000}
                  step="any"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-3 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Incluir
                </button>
              </div>
            </div>
          </form>

          {/* Lista planejada do dia */}
          {dayItems.length === 0 ? (
            <div className="bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl p-6 text-center space-y-1">
              <Utensils className="w-6 h-6 text-slate-600 mx-auto" />
              <p className="text-xs font-bold text-slate-300">
                Nenhum alimento planejado para {weekdayMeta.full}
              </p>
              <p className="text-[11px] text-slate-500">
                Adicione alimentos acima ou copie suas refeições de hoje para montar a semana.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {MEAL_CATEGORIES.map(({ value: mName }) => {
                const slotItems = dayItems.filter((i) => i.meal === mName);
                if (slotItems.length === 0) return null;
                return (
                  <div key={mName} className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                      <span className="text-xs font-bold text-emerald-400">{mName}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {Math.round(slotItems.reduce((a, b) => a + b.calories, 0))} kcal
                      </span>
                    </div>
                    {slotItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800/80 rounded-xl px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {item.unit === 'un' ? `${item.quantity} un.` : `${item.quantity}${item.unit}`} ·{' '}
                            {item.calories} kcal · P: {item.protein}g
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveWeeklyItem(item.id)}
                          aria-label={`Remover ${item.name} do cardápio`}
                          className="text-slate-400 hover:text-rose-400 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400 tabular-nums">
            Total na semana: <strong className="text-slate-200">{weeklyPlan.length} itens</strong>
          </span>
          <button
            type="button"
            disabled={weeklyPlan.length === 0}
            onClick={() => {
              onGenerateShoppingFromPlan();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition"
          >
            <ShoppingBasket className="w-4 h-4" /> Gerar Lista de Compras pelo Cardápio
          </button>
        </div>
      </div>
    </div>
  );
};
