import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  Bookmark,
  Check,
  Copy,
  Droplets,
  Moon,
  Pencil,
  Pill,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { MEAL_CATEGORIES } from '../data/foods';
import type {
  DayData,
  FavoriteMeal,
  FoodCatalogItem,
  FoodUnit,
  LoggedFoodItem,
  MealCategory,
  ReminderSettings,
  SupplementItem,
  WaterPreset,
} from '../types/nutriflow';
import {
  DEFAULT_WATER_PRESETS,
  formatDateBR,
  getDefaultMealByLocalHour,
  getOffsetDateISO,
  getPreviousDateISO,
  isWheySupplementName,
  resolveSmartSourceMeal,
} from '../utils/calculations';
import { ThemedDatePicker, ThemedSelect } from './ThemedPickers';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface EditLoggedFoodModalProps {
  item: LoggedFoodItem | null;
  onClose: () => void;
  onSave: (updated: LoggedFoodItem) => void;
}

export const EditLoggedFoodModal: React.FC<EditLoggedFoodModalProps> = ({
  item,
  onClose,
  onSave,
}) => {
  const [quantity, setQuantity] = useState('');
  const [meal, setMeal] = useState<MealCategory>('Café da Manhã');
  const [time, setTime] = useState('');

  useEffect(() => {
    if (item) {
      setQuantity(String(item.quantity));
      setMeal(item.meal);
      setTime(item.time || '');
    }
  }, [item]);

  useBodyScrollLock(Boolean(item));

  if (!item) return null;

  const baseQty = Math.max(0.01, Number(item.quantity) || 1);
  const nextQty = Math.min(5000, Math.max(0.1, Number(quantity) || 0));
  const ratio = nextQty / baseQty;
  const nextCal = Math.min(20000, Math.max(0, Math.round((Number(item.calories) || 0) * ratio)));
  const nextProt = Math.min(2000, Math.max(0, Math.round((Number(item.protein) || 0) * ratio * 10) / 10));
  const nextCarb = Math.min(2000, Math.max(0, Math.round((Number(item.carbs) || 0) * ratio * 10) / 10));
  const nextFat = Math.min(2000, Math.max(0, Math.round((Number(item.fat) || 0) * ratio * 10) / 10));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawQty = Number(quantity);
    if (!Number.isFinite(rawQty) || rawQty <= 0) return;
    const cleanTime = /^\d{2}:\d{2}$/.test(time.trim()) ? time.trim() : undefined;
    const nextItem: LoggedFoodItem = {
      ...item,
      meal,
      quantity: Math.round(nextQty * 100) / 100,
      calories: nextCal,
      protein: nextProt,
      carbs: nextCarb,
      fat: nextFat,
    };
    if (cleanTime) {
      nextItem.time = cleanTime;
    } else {
      delete nextItem.time;
    }
    onSave(nextItem);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-white">Editar Alimento</h3>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[260px]">{item.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Refeição</label>
          <ThemedSelect
            title="Escolher Refeição"
            ariaLabel="Refeição"
            value={meal}
            onChange={(val) => setMeal(val as MealCategory)}
            options={MEAL_CATEGORIES.map((m) => ({
              value: m.value,
              label: m.label,
            }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Quantidade ({item.unit})
            </label>
            <input
              type="number"
              min={0.1}
              max={5000}
              step="any"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Horário (opcional)
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex items-center justify-between text-xs tabular-nums">
          <div className="text-slate-300">
            <span className="text-rose-400">P: {nextProt}g</span> ·{' '}
            <span className="text-amber-400">C: {nextCarb}g</span> ·{' '}
            <span className="text-teal-400">G: {nextFat}g</span>
          </div>
          <span className="text-sm font-extrabold text-emerald-400">{nextCal} kcal</span>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white transition"
          >
            Salvar Alterações
          </button>
        </div>
      </form>
    </div>
  );
};

interface CustomFoodsModalProps {
  open: boolean;
  customFoods: FoodCatalogItem[];
  onClose: () => void;
  onUpdateFood: (updated: FoodCatalogItem) => void;
  onDeleteFood: (foodId: string) => void;
}

export const CustomFoodsModal: React.FC<CustomFoodsModalProps> = ({
  open,
  customFoods,
  onClose,
  onUpdateFood,
  onDeleteFood,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<FoodUnit>('g');
  const [calPer100, setCalPer100] = useState('');
  const [protPer100, setProtPer100] = useState('');
  const [carbPer100, setCarbPer100] = useState('');
  const [fatPer100, setFatPer100] = useState('');

  useBodyScrollLock(open);

  if (!open) return null;

  const startEdit = (item: FoodCatalogItem) => {
    setEditingId(item.id);
    setName(item.name);
    setUnit(item.unit);
    setCalPer100(String(item.calPer100));
    setProtPer100(String(item.protPer100));
    setCarbPer100(String(item.carbPer100));
    setFatPer100(String(item.fatPer100));
  };

  const handleSaveEdit = (original: FoodCatalogItem) => {
    onUpdateFood({
      ...original,
      name: (name.trim() || original.name).slice(0, 120),
      unit,
      calPer100: Math.min(2000, Math.max(0, Math.round(Number(calPer100) || 0))),
      protPer100: Math.min(500, Math.max(0, Math.round((Number(protPer100) || 0) * 10) / 10)),
      carbPer100: Math.min(500, Math.max(0, Math.round((Number(carbPer100) || 0) * 10) / 10)),
      fatPer100: Math.min(500, Math.max(0, Math.round((Number(fatPer100) || 0) * 10) / 10)),
    });
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base font-extrabold text-white">Alimentos Salvos da Busca</h3>
            <p className="text-xs text-slate-400">
              Edite calorias/macros ou remova itens adicionados pelas buscas ou cadastro manual.
            </p>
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

        <div className="overflow-y-auto overscroll-contain touch-pan-y py-4 space-y-2.5 flex-1">
          {customFoods.length === 0 ? (
            <div className="text-center py-8 bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl">
              <p className="text-xs font-semibold text-slate-300">
                Nenhum alimento personalizado salvo ainda.
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Pesquise um alimento ou cadastre manualmente para ele aparecer aqui.
              </p>
            </div>
          ) : (
            customFoods.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5"
                >
                  {!isEditing ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{item.name}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {item.calPer100} kcal/{item.unit === 'un' ? 'un' : `100${item.unit}`} · P:{' '}
                          {item.protPer100}g · C: {item.carbPer100}g · G: {item.fatPer100}g
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          title="Editar alimento"
                          className="p-2 min-h-[36px] min-w-[36px] rounded-xl text-sky-400 hover:bg-sky-500/15 transition flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFood(item.id)}
                          title="Excluir da lista"
                          className="p-2 min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="sm:col-span-2 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none"
                          placeholder="Nome do alimento"
                        />
                        <ThemedSelect
                          title="Medida do Alimento"
                          ariaLabel="Unidade"
                          value={unit}
                          onChange={(val) => setUnit(val as FoodUnit)}
                          options={[
                            { value: 'g', label: 'por 100g' },
                            { value: 'ml', label: 'por 100ml' },
                            { value: 'un', label: 'por 1 un.' },
                          ]}
                          className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[38px] text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-0.5">Kcal</label>
                          <input
                            type="number"
                            value={calPer100}
                            onChange={(e) => setCalPer100(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-rose-300 mb-0.5">Prot (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={protPer100}
                            onChange={(e) => setProtPer100(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-amber-300 mb-0.5">Carb (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={carbPer100}
                            onChange={(e) => setCarbPer100(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-teal-300 mb-0.5">Gord (g)</label>
                          <input
                            type="number"
                            step="0.1"
                            value={fatPer100}
                            onChange={(e) => setFatPer100(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white tabular-nums"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(item)}
                          className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold inline-flex items-center gap-1 transition"
                        >
                          <Check className="w-3.5 h-3.5" /> Salvar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface FavoriteMealsModalProps {
  open: boolean;
  favorites: FavoriteMeal[];
  onClose: () => void;
  onApplyFavorite: (fav: FavoriteMeal, targetMeal: MealCategory) => void;
  onDeleteFavorite: (favId: string) => void;
}

export const FavoriteMealsModal: React.FC<FavoriteMealsModalProps> = ({
  open,
  favorites,
  onClose,
  onApplyFavorite,
  onDeleteFavorite,
}) => {
  const [targetMealMap, setTargetMealMap] = useState<Record<string, MealCategory>>({});

  useBodyScrollLock(open);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Bookmark className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-extrabold text-white">Refeições Favoritas</h3>
              <p className="text-xs text-slate-400">
                Lance pratos que você repete no dia a dia com 1 toque.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain touch-pan-y py-4 space-y-3 flex-1">
          {favorites.length === 0 ? (
            <div className="text-center py-8 bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl px-4">
              <p className="text-xs font-semibold text-slate-300">Nenhuma refeição favorita salva.</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Registre os alimentos de uma refeição (ex.: Café da Manhã) e toque em "Salvar Favorito" ao lado do nome da refeição.
              </p>
            </div>
          ) : (
            favorites.map((fav) => {
              const totalKcal = Math.round(fav.items.reduce((acc, i) => acc + i.calories, 0));
              const chosenMeal = targetMealMap[fav.id] || fav.defaultMeal;
              return (
                <div
                  key={fav.id}
                  className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-white">{fav.name}</h4>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {fav.items.length} {fav.items.length === 1 ? 'item' : 'itens'} · {totalKcal} kcal
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteFavorite(fav.id)}
                      title="Excluir favorito"
                      className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {fav.items.map((i) => `${i.name} (${i.quantity}${i.unit})`).join(' · ')}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <div className="min-w-[155px]">
                      <ThemedSelect
                        title="Lançar em qual refeição?"
                        ariaLabel="Refeição de destino"
                        value={chosenMeal}
                        onChange={(val) =>
                          setTargetMealMap((prev) => ({
                            ...prev,
                            [fav.id]: val as MealCategory,
                          }))
                        }
                        options={MEAL_CATEGORIES.map((m) => ({
                          value: m.value,
                          label: m.label,
                        }))}
                        className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[38px] text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyFavorite(fav, chosenMeal);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-3.5 py-2 min-h-[38px] rounded-xl transition ml-auto"
                    >
                      <Plus className="w-3.5 h-3.5" /> Lançar no Dia
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface SaveFavoriteModalProps {
  mealName: MealCategory | null;
  itemsCount: number;
  onClose: () => void;
  onConfirm: (favoriteTitle: string) => void;
}

export const SaveFavoriteModal: React.FC<SaveFavoriteModalProps> = ({
  mealName,
  itemsCount,
  onClose,
  onConfirm,
}) => {
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (mealName) {
      setTitle(`Meu ${mealName}`);
    }
  }, [mealName]);

  useBodyScrollLock(Boolean(mealName));

  if (!mealName) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onConfirm(clean);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-white">Salvar Refeição Favorita</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {mealName} · {itemsCount} {itemsCount === 1 ? 'item' : 'itens'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Nome do Favorito</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Café da manhã reforçado"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-400 hover:bg-amber-300 text-slate-950"
          >
            Salvar Favorito
          </button>
        </div>
      </form>
    </div>
  );
};

interface CopyMealModalProps {
  open: boolean;
  selectedDate: string;
  initialMeal: MealCategory | null;
  days: Record<string, DayData>;
  onClose: () => void;
  onCopyMeal: (sourceDate: string, sourceMeal: MealCategory, targetMeal: MealCategory) => void;
}

export const CopyMealModal: React.FC<CopyMealModalProps> = ({
  open,
  selectedDate,
  initialMeal,
  days,
  onClose,
  onCopyMeal,
}) => {
  const yesterday = getPreviousDateISO(selectedDate);
  const twoDaysAgo = getOffsetDateISO(selectedDate, -2);

  const [sourceDate, setSourceDate] = useState(yesterday);
  const [sourceMeal, setSourceMeal] = useState<MealCategory>(
    () => initialMeal || getDefaultMealByLocalHour(),
  );
  const [targetMeal, setTargetMeal] = useState<MealCategory>(
    () => initialMeal || getDefaultMealByLocalHour(),
  );
  const wasOpenRef = useRef(false);

  const recentDatesWithFoods = useMemo(() => {
    return Object.entries(days)
      .filter(([iso, d]) => iso !== selectedDate && Array.isArray(d.foods) && d.foods.length > 0)
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 4)
      .map(([iso]) => iso);
  }, [days, selectedDate]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    const desiredMeal = initialMeal || getDefaultMealByLocalHour();
    const resolved = resolveSmartSourceMeal(days[yesterday]?.foods, desiredMeal);
    setSourceDate(yesterday);
    setSourceMeal(resolved.selectedMeal);
    setTargetMeal(resolved.selectedMeal);
  }, [open, initialMeal, yesterday, days]);

  useBodyScrollLock(open);

  if (!open) return null;

  const sourceDayFoods = days[sourceDate]?.foods || [];
  const { summaries: sourceMealSummaries, hasAnyItems: hasAnySourceItems } = resolveSmartSourceMeal(
    sourceDayFoods,
    sourceMeal,
  );
  const itemsInMeal = sourceDayFoods.filter((f) => f.meal === sourceMeal);
  const mealKcal = Math.round(
    itemsInMeal.reduce((acc, i) => acc + (Number(i.calories) || 0), 0),
  );
  const formattedMealKcal = mealKcal.toLocaleString('pt-BR');

  const quickDateChoices = Array.from(
    new Set([yesterday, twoDaysAgo, ...recentDatesWithFoods]),
  )
    .filter((iso) => iso !== selectedDate)
    .slice(0, 4);

  const handleSelectSourceDate = (nextDate: string) => {
    const preferredMeal = initialMeal || getDefaultMealByLocalHour();
    const resolved = resolveSmartSourceMeal(days[nextDate]?.foods, preferredMeal);
    setSourceDate(nextDate);
    setSourceMeal(resolved.selectedMeal);
    setTargetMeal(resolved.selectedMeal);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnySourceItems || itemsInMeal.length === 0) return;
    onCopyMeal(sourceDate, sourceMeal, targetMeal);
    onClose();
  };

  const confirmSummary = `${itemsInMeal.length} ${itemsInMeal.length === 1 ? 'item' : 'itens'} · ${formattedMealKcal} kcal`;
  const confirmButtonText =
    hasAnySourceItems && itemsInMeal.length > 0
      ? `Copiar ${sourceMeal} (${confirmSummary})`
      : 'Copiar Refeição';
  const confirmAriaLabel =
    hasAnySourceItems && itemsInMeal.length > 0
      ? `Copiar ${sourceMeal} (${confirmSummary}) para ${targetMeal}`
      : 'Nenhuma refeição com alimentos disponível para copiar';

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 my-auto min-w-0"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-sky-500/15 text-sky-400 p-2 rounded-xl shrink-0">
              <Copy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white">Copiar Só Uma Refeição</h3>
              <p className="text-xs text-slate-400">
                Repita apenas uma refeição de outro dia para {formatDateBR(selectedDate)}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-300">De qual data copiar?</label>
          <div className="flex flex-wrap gap-1.5">
            {quickDateChoices.map((iso) => {
              const label =
                iso === yesterday
                  ? `Ontem (${formatDateBR(iso).slice(0, 5)})`
                  : iso === twoDaysAgo
                    ? `Anteontem (${formatDateBR(iso).slice(0, 5)})`
                    : formatDateBR(iso).slice(0, 5);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handleSelectSourceDate(iso)}
                  className={`text-xs font-semibold px-3 py-2 min-h-[44px] rounded-xl border transition tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    sourceDate === iso
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <ThemedDatePicker
            title="De qual data copiar?"
            ariaLabel="Data de origem"
            value={sourceDate}
            onChange={handleSelectSourceDate}
            markedDates={
              new Set(
                Object.keys(days).filter((iso) => (days[iso]?.foods?.length || 0) > 0),
              )
            }
            className="min-h-[44px] text-xs"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-300">Refeição de origem</label>
          <div className="grid grid-cols-2 gap-2">
            {sourceMealSummaries.map((summary) => {
              const isEmpty = summary.count === 0;
              const isSelected = !isEmpty && sourceMeal === summary.meal;
              const formattedKcal = summary.calories.toLocaleString('pt-BR');
              const countText = `${summary.count} ${summary.count === 1 ? 'item' : 'itens'} · ${formattedKcal} kcal`;
              const buttonAriaLabel = isEmpty
                ? `${summary.meal}, vazio, sem alimentos registrados neste dia`
                : `${summary.meal} · ${countText}`;
              return (
                <button
                  key={summary.meal}
                  type="button"
                  disabled={isEmpty}
                  aria-pressed={isSelected}
                  aria-label={buttonAriaLabel}
                  onClick={() => {
                    if (isEmpty) return;
                    setSourceMeal(summary.meal);
                    setTargetMeal(summary.meal);
                  }}
                  className={`w-full min-h-[48px] px-3 py-2 rounded-2xl border text-left flex flex-col justify-center gap-0.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isEmpty
                      ? 'bg-slate-950/40 border-slate-800/70 text-slate-500 opacity-60 cursor-not-allowed'
                      : isSelected
                        ? 'bg-sky-500/20 border-sky-400/60 text-white shadow-sm shadow-sky-500/10'
                        : 'bg-slate-950/80 border-slate-800 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <span className="text-xs font-extrabold leading-snug break-words">
                    {summary.meal}
                  </span>
                  <span
                    className={`text-[11px] font-semibold leading-snug tabular-nums break-words ${
                      isEmpty
                        ? 'text-slate-500'
                        : isSelected
                          ? 'text-sky-200'
                          : 'text-emerald-300/90'
                    }`}
                  >
                    {isEmpty ? 'vazio' : countText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Lançar em</label>
          <ThemedSelect
            title="Refeição de Destino"
            ariaLabel="Lançar em"
            value={targetMeal}
            onChange={(val) => setTargetMeal(val as MealCategory)}
            options={MEAL_CATEGORIES.map((m) => ({
              value: m.value,
              label: m.label,
            }))}
            className="px-3 py-2 min-h-[44px] text-xs"
          />
        </div>

        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-1.5 max-h-40 overflow-y-auto">
          {!hasAnySourceItems ? (
            <div className="text-center py-1 space-y-1">
              <p className="text-xs font-bold text-slate-300">
                Nenhum alimento registrado em {formatDateBR(sourceDate)}
              </p>
              <p className="text-[11px] text-slate-400">
                Escolha outra data acima para copiar uma refeição.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-300">
                  Itens encontrados ({itemsInMeal.length})
                </span>
                {itemsInMeal.length > 0 && (
                  <span className="font-extrabold text-emerald-400 tabular-nums">
                    {formattedMealKcal} kcal
                  </span>
                )}
              </div>
              {itemsInMeal.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhum alimento registrado em {sourceMeal} no dia {formatDateBR(sourceDate)}.
                </p>
              ) : (
                <ul className="space-y-1">
                  {itemsInMeal.map((item) => (
                    <li
                      key={item.id}
                      className="text-[11px] text-slate-300 flex items-center justify-between gap-2 tabular-nums"
                    >
                      <span className="truncate">
                        {item.name} ({item.quantity}
                        {item.unit === 'un' ? ' un.' : item.unit})
                      </span>
                      <span className="text-slate-400 shrink-0">{item.calories} kcal</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!hasAnySourceItems || itemsInMeal.length === 0}
            aria-label={confirmAriaLabel}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-extrabold leading-snug bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white transition text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {confirmButtonText}
          </button>
        </div>
      </form>
    </div>
  );
};

interface WaterPresetsModalProps {
  open: boolean;
  presets: WaterPreset[];
  onClose: () => void;
  onSavePresets: (next: WaterPreset[]) => void;
}

export const WaterPresetsModal: React.FC<WaterPresetsModalProps> = ({
  open,
  presets,
  onClose,
  onSavePresets,
}) => {
  const [draft, setDraft] = useState<Array<{ label: string; ml: string }>>([]);

  useEffect(() => {
    if (open) {
      setDraft(
        presets.slice(0, 3).map((p) => ({
          label: p.label,
          ml: String(p.ml),
        })),
      );
    }
  }, [open, presets]);

  useBodyScrollLock(open);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: WaterPreset[] = draft.map((row, idx) => {
      const numeric = Math.round(Number(row.ml) || DEFAULT_WATER_PRESETS[idx].ml);
      const clamped = Math.max(50, Math.min(3000, numeric));
      const cleanLabel = row.label.trim() || `${clamped} ml`;
      return { ml: clamped, label: cleanLabel.slice(0, 18) };
    });
    onSavePresets(next);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="bg-sky-500/15 text-sky-400 p-2 rounded-xl">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Botões de Água</h3>
              <p className="text-xs text-slate-400">
                Ajuste para o tamanho real do seu copo ou garrafa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {draft.map((row, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 gap-2 items-center bg-slate-950/70 border border-slate-800 rounded-2xl p-3"
            >
              <div className="col-span-7">
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                  Nome do botão {idx + 1}
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={row.label}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                    )
                  }
                  placeholder="Ex: Garrafa 750ml"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="col-span-5">
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                  Volume (ml)
                </label>
                <input
                  type="number"
                  min={50}
                  max={3000}
                  step={10}
                  required
                  value={row.ml}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, ml: e.target.value } : item)),
                    )
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white tabular-nums outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() =>
              setDraft(DEFAULT_WATER_PRESETS.map((p) => ({ label: p.label, ml: String(p.ml) })))
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-sky-300 px-2 py-1.5 rounded-lg transition"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Restaurar padrão
          </button>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold bg-sky-400 hover:bg-sky-300 text-slate-950 transition"
            >
              Salvar Botões
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

interface CompareFoodsModalProps {
  open: boolean;
  catalog: FoodCatalogItem[];
  onClose: () => void;
  onSelectFood: (foodId: string, qty: number) => void;
}

export const CompareFoodsModal: React.FC<CompareFoodsModalProps> = ({
  open,
  catalog,
  onClose,
  onSelectFood,
}) => {
  const [foodAId, setFoodAId] = useState('');
  const [foodBId, setFoodBId] = useState('');
  const [qtyA, setQtyA] = useState('100');
  const [qtyB, setQtyB] = useState('100');

  useEffect(() => {
    if (!open || catalog.length === 0) return;
    const defaultA = catalog.find((i) => i.id === 'cuscuz_milho') || catalog[0];
    const defaultB =
      catalog.find((i) => i.id === 'pao_frances_un') ||
      catalog[Math.min(1, catalog.length - 1)];
    setFoodAId(defaultA.id);
    setFoodBId(defaultB.id);
    setQtyA(defaultA.unit === 'un' ? '1' : '100');
    setQtyB(defaultB.unit === 'un' ? '1' : '100');
  }, [open, catalog]);

  useBodyScrollLock(open && catalog.length > 0);

  if (!open || catalog.length === 0) return null;

  const itemA = catalog.find((i) => i.id === foodAId) || catalog[0];
  const itemB = catalog.find((i) => i.id === foodBId) || catalog[Math.min(1, catalog.length - 1)];

  const calcValues = (item: FoodCatalogItem, rawQty: string) => {
    const q = Math.max(0.1, Number(rawQty) || (item.unit === 'un' ? 1 : 100));
    const factor = item.unit === 'un' ? q : q / 100;
    return {
      qty: q,
      kcal: Math.round(item.calPer100 * factor),
      prot: Math.round(item.protPer100 * factor * 10) / 10,
      carb: Math.round(item.carbPer100 * factor * 10) / 10,
      fat: Math.round(item.fatPer100 * factor * 10) / 10,
    };
  };

  const valA = calcValues(itemA, qtyA);
  const valB = calcValues(itemB, qtyB);

  const lowerKcal = valA.kcal === valB.kcal ? 'tie' : valA.kcal < valB.kcal ? 'A' : 'B';
  const higherProt = valA.prot === valB.prot ? 'tie' : valA.prot > valB.prot ? 'A' : 'B';
  const lowerCarb = valA.carb === valB.carb ? 'tie' : valA.carb < valB.carb ? 'A' : 'B';
  const lowerFat = valA.fat === valB.fat ? 'tie' : valA.fat < valB.fat ? 'A' : 'B';

  const handleSelectAId = (id: string) => {
    setFoodAId(id);
    const found = catalog.find((c) => c.id === id);
    if (found) setQtyA(found.unit === 'un' ? '1' : '100');
  };

  const handleSelectBId = (id: string) => {
    setFoodBId(id);
    const found = catalog.find((c) => c.id === id);
    if (found) setQtyB(found.unit === 'un' ? '1' : '100');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[88vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500/15 text-emerald-400 p-2 rounded-xl">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Comparar 2 Alimentos</h3>
              <p className="text-xs text-slate-400">
                Veja calorias e macros lado a lado na porção que preferir.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-950/80 border border-emerald-500/30 rounded-2xl p-3 space-y-2">
              <span className="text-[11px] font-bold text-emerald-400 block">Alimento A</span>
              <ThemedSelect
                title="Escolher Alimento A"
                ariaLabel="Alimento A"
                searchable
                searchPlaceholder="Buscar alimento A..."
                value={itemA.id}
                onChange={handleSelectAId}
                options={catalog.map((c) => ({
                  value: c.id,
                  label: c.name,
                  badge: `${c.calPer100} kcal`,
                }))}
                className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[40px] text-xs"
              />
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-slate-400 shrink-0">Porção ({itemA.unit}):</label>
                <input
                  type="number"
                  min={0.5}
                  max={2000}
                  step="any"
                  value={qtyA}
                  onChange={(e) => setQtyA(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="bg-slate-950/80 border border-sky-500/30 rounded-2xl p-3 space-y-2">
              <span className="text-[11px] font-bold text-sky-400 block">Alimento B</span>
              <ThemedSelect
                title="Escolher Alimento B"
                ariaLabel="Alimento B"
                searchable
                searchPlaceholder="Buscar alimento B..."
                value={itemB.id}
                onChange={handleSelectBId}
                options={catalog.map((c) => ({
                  value: c.id,
                  label: c.name,
                  badge: `${c.calPer100} kcal`,
                }))}
                className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[40px] text-xs"
              />
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-slate-400 shrink-0">Porção ({itemB.unit}):</label>
                <input
                  type="number"
                  min={0.5}
                  max={2000}
                  step="any"
                  value={qtyB}
                  onChange={(e) => setQtyB(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white tabular-nums outline-none"
                />
              </div>
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl divide-y divide-slate-800/80">
            {[
              {
                label: 'Calorias',
                aText: `${valA.kcal} kcal`,
                bText: `${valB.kcal} kcal`,
                winner: lowerKcal,
                winTag: 'Menos cal.',
                aVal: valA.kcal,
                bVal: valB.kcal,
              },
              {
                label: 'Proteínas',
                aText: `${valA.prot} g`,
                bText: `${valB.prot} g`,
                winner: higherProt,
                winTag: 'Mais prot.',
                aVal: valA.prot,
                bVal: valB.prot,
              },
              {
                label: 'Carboidratos',
                aText: `${valA.carb} g`,
                bText: `${valB.carb} g`,
                winner: lowerCarb,
                winTag: 'Menos carb.',
                aVal: valA.carb,
                bVal: valB.carb,
              },
              {
                label: 'Gorduras',
                aText: `${valA.fat} g`,
                bText: `${valB.fat} g`,
                winner: lowerFat,
                winTag: 'Menos gord.',
                aVal: valA.fat,
                bVal: valB.fat,
              },
            ].map((row) => {
              const maxVal = Math.max(1, row.aVal, row.bVal);
              const pctA = Math.round((row.aVal / maxVal) * 100);
              const pctB = Math.round((row.bVal / maxVal) * 100);
              return (
                <div key={row.label} className="p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className={row.winner === 'A' ? 'text-emerald-400 tabular-nums' : 'text-slate-200 tabular-nums'}>
                      {row.aText}
                      {row.winner === 'A' && (
                        <span className="ml-1.5 text-[10px] font-extrabold text-emerald-300">
                          · {row.winTag}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">{row.label}</span>
                    <span className={row.winner === 'B' ? 'text-sky-400 tabular-nums' : 'text-slate-200 tabular-nums'}>
                      {row.winner === 'B' && (
                        <span className="mr-1.5 text-[10px] font-extrabold text-sky-300">
                          {row.winTag} ·
                        </span>
                      )}
                      {row.bText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden flex justify-end">
                      <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${pctA}%` }} />
                    </div>
                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                      <div className="h-full bg-sky-400 rounded-full" style={{ width: `${pctB}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onSelectFood(itemA.id, valA.qty);
                onClose();
              }}
              className="bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-xs py-2.5 px-3 min-h-[42px] rounded-xl transition truncate"
            >
              Usar A ({valA.qty}{itemA.unit})
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectFood(itemB.id, valB.qty);
                onClose();
              }}
              className="bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 font-bold text-xs py-2.5 px-3 min-h-[42px] rounded-xl transition truncate"
            >
              Usar B ({valB.qty}{itemB.unit})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface WaterReminderModalProps {
  open: boolean;
  reminder: ReminderSettings;
  onClose: () => void;
  onToggleReminder: (enabled: boolean) => void;
  onChangeReminderInterval: (minutes: number) => void;
  onUpdateQuietHours: (quietHoursEnabled: boolean, startHour: number, endHour: number) => void;
  onRequestPushPermission: () => void;
  onTestReminder: () => void;
}

export const WaterReminderModal: React.FC<WaterReminderModalProps> = ({
  open,
  reminder,
  onClose,
  onToggleReminder,
  onChangeReminderInterval,
  onUpdateQuietHours,
  onRequestPushPermission,
  onTestReminder,
}) => {
  useBodyScrollLock(open);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-sky-500/15 text-sky-400 p-2 rounded-xl">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Lembretes de Água</h3>
              <p className="text-xs text-slate-400">
                Configure intervalos, horário de silêncio e notificações.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between bg-slate-950/70 border border-slate-800 rounded-2xl px-4 py-3">
          <div>
            <span className="text-sm font-bold text-white block">Ativar lembretes</span>
            <span className="text-[11px] text-slate-400">Inclui botão +200 ml na notificação</span>
          </div>
          <label className="inline-flex items-center cursor-pointer min-h-[44px] px-1">
            <input
              type="checkbox"
              aria-label="Ativar lembretes de água"
              checked={reminder.enabled}
              onChange={(e) => onToggleReminder(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[3px] after:left-[3px] after:bg-white after:rounded-full after:h-[18px] after:w-[18px] after:transition-all relative peer-checked:bg-emerald-500" />
          </label>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Frequência do aviso</label>
            <ThemedSelect
              title="Frequência do Aviso"
              ariaLabel="Intervalo do lembrete"
              value={String(reminder.intervalMinutes)}
              onChange={(val) => onChangeReminderInterval(Number(val))}
              options={[
                { value: '15', label: 'A cada 15 minutos' },
                { value: '30', label: 'A cada 30 minutos' },
                { value: '45', label: 'A cada 45 minutos' },
                { value: '60', label: 'A cada 1 hora' },
                { value: '90', label: 'A cada 1h 30min' },
                { value: '120', label: 'A cada 2 horas' },
              ]}
            />
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={reminder.quietHoursEnabled}
                onChange={(e) =>
                  onUpdateQuietHours(
                    e.target.checked,
                    reminder.startHour ?? 7,
                    reminder.endHour ?? 22,
                  )
                }
                className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
              />
              <Moon className="w-3.5 h-3.5 text-sky-400" />
              <span>Não perturbe à noite</span>
            </label>

            {reminder.quietHoursEnabled && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 tabular-nums">
                <span>Avisar das</span>
                <div className="w-24">
                  <ThemedSelect
                    title="Hora de Início"
                    ariaLabel="Início dos lembretes"
                    value={String(reminder.startHour ?? 7)}
                    onChange={(val) =>
                      onUpdateQuietHours(true, Number(val), reminder.endHour ?? 22)
                    }
                    options={Array.from({ length: 24 }, (_, h) => ({
                      value: String(h),
                      label: `${String(h).padStart(2, '0')}h`,
                    }))}
                    className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[38px] text-xs"
                  />
                </div>
                <span>às</span>
                <div className="w-24">
                  <ThemedSelect
                    title="Hora de Término"
                    ariaLabel="Fim dos lembretes"
                    value={String(reminder.endHour ?? 22)}
                    onChange={(val) =>
                      onUpdateQuietHours(true, reminder.startHour ?? 7, Number(val))
                    }
                    options={Array.from({ length: 24 }, (_, h) => ({
                      value: String(h),
                      label: `${String(h).padStart(2, '0')}h`,
                    }))}
                    className="bg-slate-900 border-slate-700 px-2.5 py-2 min-h-[38px] text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onRequestPushPermission}
            className="flex-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold px-3 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Bell className="w-4 h-4" /> Liberar Notificações
          </button>
          <button
            type="button"
            onClick={onTestReminder}
            className="bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-bold px-4 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4" /> Testar Aviso
          </button>
        </div>
      </div>
    </div>
  );
};

interface SupplementsModalProps {
  open: boolean;
  supplements: SupplementItem[];
  onClose: () => void;
  onAddSupplement: (item: Omit<SupplementItem, 'id'>) => void;
  onRemoveSupplement: (id: string) => void;
}

const COMMON_SUPPLEMENTS: Array<Omit<SupplementItem, 'id'>> = [
  { name: 'Creatina', dose: '3g a 5g', timeHint: 'Qualquer horário' },
  { name: 'Vitamina D', dose: '2000 UI', timeHint: 'Almoço' },
  { name: 'Ômega 3', dose: '2 cápsulas', timeHint: 'Almoço / Jantar' },
  { name: 'Whey Protein', dose: '1 dose (30g)', timeHint: 'Lanche / Pós-treino' },
  { name: 'Magnésio', dose: '1 cápsula', timeHint: 'Noite' },
  { name: 'Multivitamínico', dose: '1 comprimido', timeHint: 'Café da Manhã' },
];

export const SupplementsModal: React.FC<SupplementsModalProps> = ({
  open,
  supplements,
  onClose,
  onAddSupplement,
  onRemoveSupplement,
}) => {
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [timeHint, setTimeHint] = useState('Manhã');

  useBodyScrollLock(open);

  if (!open) return null;

  const existingNames = new Set(supplements.map((s) => s.name.toLowerCase()));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onAddSupplement({
      name: clean,
      dose: dose.trim() || '1 dose',
      timeHint: timeHint.trim(),
    });
    setName('');
    setDose('');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[86vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-amber-500/15 text-amber-400 p-2 rounded-xl">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Suplementos e Vitaminas</h3>
              <p className="text-xs text-slate-400">
                Monte sua lista diária sem misturar com as calorias das refeições.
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
          <div>
            <span className="text-[11px] font-bold text-slate-400 block mb-2">
              Adicionar rápido (1 toque):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SUPPLEMENTS.map((preset) => {
                const already = existingNames.has(preset.name.toLowerCase());
                return (
                  <button
                    key={preset.name}
                    type="button"
                    disabled={already}
                    onClick={() => onAddSupplement(preset)}
                    className={`text-xs font-semibold px-3 py-1.5 min-h-[36px] rounded-xl border transition ${
                      already
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 opacity-75'
                        : 'bg-slate-950/80 border-slate-800 text-slate-200 hover:border-amber-400/50 hover:text-amber-300'
                    }`}
                  >
                    {already ? `✓ ${preset.name}` : `+ ${preset.name}`}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <span className="text-xs font-bold text-slate-200 block">Ou adicione outro item:</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome (ex: Vitamina C)"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[42px] text-xs text-white outline-none focus:ring-2 focus:ring-amber-400"
              />
              <input
                type="text"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                placeholder="Dose (ex: 500mg, 1 caps)"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[42px] text-xs text-white outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <ThemedSelect
                  title="Melhor Horário"
                  ariaLabel="Melhor horário"
                  value={timeHint}
                  onChange={setTimeHint}
                  options={[
                    { value: 'Manhã', label: 'Manhã / Em jejum' },
                    { value: 'Almoço', label: 'No Almoço' },
                    { value: 'Pré/Pós-treino', label: 'Pré ou Pós-treino' },
                    { value: 'Noite', label: 'À noite' },
                    { value: 'Qualquer horário', label: 'Qualquer horário' },
                  ]}
                  className="bg-slate-900 border-slate-700 px-3 py-2 min-h-[42px] text-xs"
                />
              </div>
              <button
                type="submit"
                className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs px-4 py-2 min-h-[42px] rounded-xl transition shrink-0"
              >
                Adicionar
              </button>
            </div>
          </form>

          {supplements.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-300 block">
                Sua lista ativa ({supplements.length})
              </span>
              {supplements.map((sup) => (
                <div
                  key={sup.id}
                  className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{sup.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {isWheySupplementName(sup.name)
                        ? '2 doses/dia · 125 kcal, 21g prot e +300 ml cada'
                        : `${sup.dose}${sup.timeHint ? ` · ${sup.timeHint}` : ''}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSupplement(sup.id)}
                    aria-label={`Remover ${sup.name}`}
                    className="text-slate-500 hover:text-rose-400 p-2 rounded-lg transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


