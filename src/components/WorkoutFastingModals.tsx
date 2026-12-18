import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Dumbbell,
  Flame,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { WorkoutCategory, WorkoutLog } from '../types/nutriflow';
import { WORKOUT_PRESETS, estimateWorkoutCalories } from '../utils/calculations';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface WorkoutModalProps {
  open: boolean;
  selectedDateLabel: string;
  userWeightKg: number;
  workouts: WorkoutLog[];
  workoutCalorieCredit: boolean;
  onToggleCalorieCredit: (enabled: boolean) => void;
  onAddWorkout: (entry: Omit<WorkoutLog, 'id'>) => void;
  onUpdateWorkout: (updated: WorkoutLog) => void;
  onRemoveWorkout: (id: string) => void;
  onClose: () => void;
}

export const WorkoutModal: React.FC<WorkoutModalProps> = ({
  open,
  selectedDateLabel,
  userWeightKg,
  workouts,
  workoutCalorieCredit,
  onToggleCalorieCredit,
  onAddWorkout,
  onUpdateWorkout,
  onRemoveWorkout,
  onClose,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<WorkoutCategory>('musculacao');
  const [customName, setCustomName] = useState('');
  const [durationMin, setDurationMin] = useState('50');
  const [manualKcal, setManualKcal] = useState('');

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setCustomName('');
      setManualKcal('');
    }
  }, [open]);

  useBodyScrollLock(open);

  const estimatedKcal = useMemo(
    () => estimateWorkoutCalories(category, Number(durationMin) || 30, userWeightKg),
    [category, durationMin, userWeightKg],
  );

  const totalBurned = useMemo(
    () => workouts.reduce((acc, w) => acc + (Number(w.caloriesBurned) || 0), 0),
    [workouts],
  );

  const totalDuration = useMemo(
    () => workouts.reduce((acc, w) => acc + (Number(w.durationMin) || 0), 0),
    [workouts],
  );

  if (!open) return null;

  const selectedPreset = WORKOUT_PRESETS.find((w) => w.category === category) || WORKOUT_PRESETS[0];

  const handleSelectCategory = (cat: WorkoutCategory) => {
    setCategory(cat);
    if (!editingId) {
      const preset = WORKOUT_PRESETS.find((w) => w.category === cat);
      if (preset) {
        setDurationMin(String(preset.defaultDurationMin));
      }
      setManualKcal('');
    }
  };

  const startEditWorkout = (w: WorkoutLog) => {
    setEditingId(w.id);
    setCategory(w.category);
    setCustomName(w.name);
    setDurationMin(String(w.durationMin));
    setManualKcal(String(w.caloriesBurned));
  };

  const cancelEditWorkout = () => {
    setEditingId(null);
    setCategory('musculacao');
    setCustomName('');
    setDurationMin('50');
    setManualKcal('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(600, Math.round(Number(durationMin) || 30)));
    const kcal =
      manualKcal.trim() !== ''
        ? Math.max(0, Math.min(5000, Math.round(Number(manualKcal) || 0)))
        : estimatedKcal;
    const name = customName.trim() || selectedPreset.label;
    if (editingId) {
      onUpdateWorkout({
        id: editingId,
        name: name.slice(0, 80),
        category,
        durationMin: mins,
        caloriesBurned: kcal,
      });
      cancelEditWorkout();
    } else {
      onAddWorkout({
        name: name.slice(0, 80),
        category,
        durationMin: mins,
        caloriesBurned: kcal,
      });
      setCustomName('');
      setManualKcal('');
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500/15 text-emerald-400 p-2 rounded-xl border border-emerald-500/30">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Treinos & Gasto Calórico</h3>
              <p className="text-xs text-slate-400">
                {selectedDateLabel} · Estimativa calculada para {userWeightKg.toFixed(1)} kg
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de treinos"
            className="text-slate-400 hover:text-white min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-4 py-4 pr-1">
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">Somar gasto à meta calórica do dia</p>
              <p className="text-[11px] text-slate-400 leading-snug">
                Quando ativo, as calorias gastas no treino aumentam seu saldo restante de comida hoje.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={workoutCalorieCredit}
              onClick={() => onToggleCalorieCredit(!workoutCalorieCredit)}
              className={`shrink-0 px-3 py-2 min-h-[38px] rounded-xl text-xs font-extrabold border transition ${
                workoutCalorieCredit
                  ? 'bg-emerald-500 text-white border-emerald-400'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
              }`}
            >
              {workoutCalorieCredit ? 'Ativado' : 'Desligado'}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-2">Escolha a atividade</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {WORKOUT_PRESETS.map((preset) => {
                  const active = preset.category === category;
                  return (
                    <button
                      key={preset.category}
                      type="button"
                      onClick={() => handleSelectCategory(preset.category)}
                      className={`px-2.5 py-2 min-h-[40px] rounded-xl text-[11px] font-bold border transition text-center ${
                        active
                          ? 'bg-emerald-500 text-white border-emerald-400'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Duração (minutos)</label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  required
                  value={durationMin}
                  onChange={(e) => setDurationMin(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Gasto (kcal) · <span className="text-sky-400">Est: {estimatedKcal}</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  placeholder={`Automático (${estimatedKcal} kcal)`}
                  value={manualKcal}
                  onChange={(e) => setManualKcal(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Descrição (opcional)
              </label>
              <input
                type="text"
                maxLength={80}
                placeholder={`Ex: ${selectedPreset.label} - Treino A`}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEditWorkout}
                  className="px-4 py-3 min-h-[46px] rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition whitespace-nowrap"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm py-3 min-h-[46px] rounded-xl transition flex items-center justify-center gap-2"
              >
                {editingId ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Salvar Alterações (
                    {manualKcal.trim() !== '' ? Math.round(Number(manualKcal) || 0) : estimatedKcal} kcal)
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> Registrar Treino (+
                    {manualKcal.trim() !== '' ? Math.round(Number(manualKcal) || 0) : estimatedKcal} kcal)
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">
                Treinos de hoje ({workouts.length})
              </span>
              {totalBurned > 0 && (
                <span className="font-extrabold text-sky-300 tabular-nums">
                  {totalDuration} min · -{totalBurned} kcal
                </span>
              )}
            </div>

            {workouts.length === 0 ? (
              <div className="bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl p-4 text-center text-xs text-slate-400">
                Nenhum treino registrado neste dia ainda.
              </div>
            ) : (
              <div className="space-y-2">
                {workouts.map((w) => {
                  const isEditingThis = editingId === w.id;
                  return (
                    <div
                      key={w.id}
                      className={`flex items-center justify-between gap-2 bg-slate-950/75 border rounded-2xl px-3.5 py-2.5 transition ${
                        isEditingThis ? 'border-emerald-500/60' : 'border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="bg-emerald-500/15 text-emerald-400 p-2 rounded-xl shrink-0">
                          <Activity className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{w.name}</p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {w.durationMin} min ·{' '}
                            <strong className="text-sky-300">{w.caloriesBurned} kcal queimadas</strong>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditWorkout(w)}
                          aria-label={`Editar ${w.name}`}
                          className="text-slate-400 hover:text-sky-400 transition min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === w.id) cancelEditWorkout();
                            onRemoveWorkout(w.id);
                          }}
                          aria-label={`Remover ${w.name}`}
                          className="text-slate-400 hover:text-rose-400 transition min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const WorkoutSummaryQuickButton: React.FC<{
  workoutsCount: number;
  burnedKcal: number;
  onClick: () => void;
}> = ({ workoutsCount, burnedKcal, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3.5 py-2 min-h-[38px] rounded-xl border transition whitespace-nowrap ${
      workoutsCount > 0
        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
        : 'bg-slate-950/80 border-slate-700 text-slate-200 hover:bg-slate-800'
    }`}
  >
    <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
    <span className="tabular-nums">
      {burnedKcal > 0 ? `Treino (-${burnedKcal} kcal)` : 'Treinos'}
    </span>
  </button>
);

export const WorkoutFlameIcon = Flame;
