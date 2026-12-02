import React, { useEffect, useState } from 'react';
import {
  Barcode,
  Bookmark,
  Camera,
  Check,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MEAL_CATEGORIES } from '../data/foods';
import type {
  FavoriteMeal,
  FoodCatalogItem,
  FoodUnit,
  LoggedFoodItem,
  MealCategory,
} from '../types/nutriflow';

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

  useEffect(() => {
    if (item) {
      setQuantity(String(item.quantity));
      setMeal(item.meal);
    }
  }, [item]);

  if (!item) return null;

  const baseQty = Math.max(0.01, Number(item.quantity) || 1);
  const nextQty = Math.max(0.1, Number(quantity) || 0);
  const ratio = nextQty / baseQty;
  const nextCal = Math.round((Number(item.calories) || 0) * ratio);
  const nextProt = Math.round((Number(item.protein) || 0) * ratio * 10) / 10;
  const nextCarb = Math.round((Number(item.carbs) || 0) * ratio * 10) / 10;
  const nextFat = Math.round((Number(item.fat) || 0) * ratio * 10) / 10;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number(quantity) || Number(quantity) <= 0) return;
    onSave({
      ...item,
      meal,
      quantity: nextQty,
      calories: nextCal,
      protein: nextProt,
      carbs: nextCarb,
      fat: nextFat,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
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
          <select
            value={meal}
            onChange={(e) => setMeal(e.target.value as MealCategory)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {MEAL_CATEGORIES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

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

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex items-center justify-between text-xs tabular-nums">
          <div className="text-slate-300">
            <span className="text-rose-400">P: {nextProt}g</span> ·{' '}
            <span className="text-amber-400">C: {nextCarb}g</span> ·{' '}
            <span className="text-indigo-400">G: {nextFat}g</span>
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
            className="px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition"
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
      name: name.trim() || original.name,
      unit,
      calPer100: Math.max(0, Math.round(Number(calPer100) || 0)),
      protPer100: Math.max(0, Math.round((Number(protPer100) || 0) * 10) / 10),
      carbPer100: Math.max(0, Math.round((Number(carbPer100) || 0) * 10) / 10),
      fatPer100: Math.max(0, Math.round((Number(fatPer100) || 0) * 10) / 10),
    });
    setEditingId(null);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base font-extrabold text-white">Alimentos Salvos da Busca</h3>
            <p className="text-xs text-slate-400">
              Edite calorias/macros ou remova itens adicionados pelas buscas e códigos de barras.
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

        <div className="overflow-y-auto py-4 space-y-2.5 flex-1">
          {customFoods.length === 0 ? (
            <div className="text-center py-8 bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl">
              <p className="text-xs font-semibold text-slate-300">
                Nenhum alimento personalizado salvo ainda.
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Pesquise um alimento ou leia um código de barras para ele aparecer aqui.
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
                        <select
                          value={unit}
                          onChange={(e) => setUnit(e.target.value as FoodUnit)}
                          className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none"
                        >
                          <option value="g">por 100g</option>
                          <option value="ml">por 100ml</option>
                          <option value="un">por 1 un.</option>
                        </select>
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
                          <label className="block text-[10px] text-indigo-300 mb-0.5">Gord (g)</label>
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
                          className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold inline-flex items-center gap-1"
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

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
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

        <div className="overflow-y-auto py-4 space-y-3 flex-1">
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
                    <select
                      value={chosenMeal}
                      onChange={(e) =>
                        setTargetMealMap((prev) => ({
                          ...prev,
                          [fav.id]: e.target.value as MealCategory,
                        }))
                      }
                      className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white outline-none"
                    >
                      {MEAL_CATEGORIES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyFavorite(fav, chosenMeal);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-3.5 py-2 min-h-[38px] rounded-xl transition ml-auto"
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

  if (!mealName) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    onConfirm(clean);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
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

interface BarcodeModalProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onScanCamera: () => void;
  onLookupCode: (code: string) => void;
  onScanImageFile: (file: File) => void;
}

export const BarcodeModal: React.FC<BarcodeModalProps> = ({
  open,
  busy,
  onClose,
  onScanCamera,
  onLookupCode,
  onScanImageFile,
}) => {
  const [manualCode, setManualCode] = useState('');

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    onLookupCode(clean);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500/15 text-emerald-400 p-2 rounded-xl">
              <Barcode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Leitor de Código de Barras</h3>
              <p className="text-xs text-slate-400">
                Aponte a câmera para o rótulo ou digite os números do código.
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

        <button
          type="button"
          disabled={busy}
          onClick={onScanCamera}
          className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
        >
          <Camera className="w-4 h-4" />
          <span>{busy ? 'Lendo código...' : 'Abrir Câmera do Celular (APK)'}</span>
        </button>

        <label className="w-full cursor-pointer bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs py-2.5 min-h-[42px] rounded-xl transition flex items-center justify-center gap-2 border border-slate-700">
          <Upload className="w-3.5 h-3.5 text-sky-400" />
          <span>Ler código de uma foto da galeria</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onScanImageFile(f);
              e.target.value = '';
            }}
          />
        </label>

        <form onSubmit={handleManualSubmit} className="pt-2 border-t border-slate-800 space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            Ou digite o código de barras (EAN-13 / UPC):
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ex: 7891000100103"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 min-h-[42px] text-xs text-white tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-4 py-2 min-h-[42px] rounded-xl transition shrink-0"
            >
              Buscar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
