import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Pencil,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FastingState,
  WorkoutCategory,
  WorkoutLog,
} from '../types/nutriflow';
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

interface FastingModalProps {
  open: boolean;
  fasting: FastingState;
  onStartFast: (protocolHours: number, customStartMs?: number) => void;
  onStopFast: () => void;
  onChangeProtocol: (protocolHours: number) => void;
  onUpdateStartTime: (startedAtMs: number) => void;
  onClose: () => void;
}

const FASTING_PROTOCOLS: Array<{ hours: number; label: string; desc: string }> = [
  { hours: 12, label: '12:12', desc: 'Leve para iniciantes' },
  { hours: 14, label: '14:10', desc: 'Intermediário suave' },
  { hours: 16, label: '16:8', desc: 'Clássico mais popular' },
  { hours: 18, label: '18:6', desc: 'Avançado' },
  { hours: 20, label: '20:4', desc: 'Protocolo intenso' },
];

export function formatDurationClock(totalMs: number): string {
  const safeSec = Math.max(0, Math.floor(totalMs / 1000));
  const h = Math.floor(safeSec / 3600);
  const m = Math.floor((safeSec % 3600) / 60);
  const s = safeSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function toDatetimeLocalValue(epochMs: number): string {
  const d = new Date(epochMs > 0 ? epochMs : Date.now());
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export const FastingModal: React.FC<FastingModalProps> = ({
  open,
  fasting,
  onStartFast,
  onStopFast,
  onChangeProtocol,
  onUpdateStartTime,
  onClose,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editingStart, setEditingStart] = useState(false);
  const [startInput, setStartInput] = useState('');

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || !fasting.isFasting) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, fasting.isFasting]);

  if (!open) return null;

  const targetMs = fasting.protocolHours * 3600 * 1000;
  const elapsedMs = fasting.isFasting && fasting.startedAt > 0 ? Math.max(0, nowMs - fasting.startedAt) : 0;
  const remainingMs = Math.max(0, targetMs - elapsedMs);
  const pct = fasting.isFasting ? Math.min(100, Math.round((elapsedMs / targetMs) * 100)) : 0;
  const goalReached = fasting.isFasting && elapsedMs >= targetMs;
  const targetEndAt = fasting.startedAt > 0 ? new Date(fasting.startedAt + targetMs) : null;

  const circumference = 2 * Math.PI * 54;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  const handleOpenEditStart = () => {
    setStartInput(toDatetimeLocalValue(fasting.startedAt));
    setEditingStart(true);
  };

  const handleSaveStartEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startInput) return;
    const parsed = new Date(startInput).getTime();
    if (!Number.isFinite(parsed) || parsed > Date.now() + 60000) return;
    onUpdateStartTime(parsed);
    setEditingStart(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 touch-none overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="bg-sky-500/15 text-sky-400 p-2 rounded-xl border border-sky-500/30">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Jejum Intermitente</h3>
              <p className="text-xs text-slate-400">
                Protocolo atual: <strong className="text-sky-300">{fasting.protocolHours}:{24 - fasting.protocolHours}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de jejum"
            className="text-slate-400 hover:text-white min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-5 py-4 pr-1">
          <div className="flex flex-col items-center justify-center bg-slate-950/75 border border-slate-800 rounded-3xl p-5">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
                <circle
                  cx="64"
                  cy="64"
                  r="54"
                  fill="none"
                  stroke="#1f232c"
                  strokeWidth="10"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="54"
                  fill="none"
                  stroke={goalReached ? '#38bdf8' : '#6350f2'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {fasting.isFasting ? (goalReached ? 'Concluído!' : 'Em jejum') : 'Janela Alimentar'}
                </span>
                <span className="text-xl font-black text-white tabular-nums mt-0.5">
                  {fasting.isFasting ? formatDurationClock(elapsedMs) : `${fasting.protocolHours}h`}
                </span>
                <span className="text-[11px] font-bold text-sky-400 tabular-nums mt-0.5">
                  {fasting.isFasting ? `${pct}% da meta` : 'Pronto para iniciar'}
                </span>
              </div>
            </div>

            {fasting.isFasting && targetEndAt ? (
              <div className="mt-3 text-center space-y-1">
                <p className="text-xs text-slate-300 tabular-nums">
                  {goalReached ? (
                    <span className="text-sky-300 font-bold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Meta de {fasting.protocolHours}h atingida!
                    </span>
                  ) : (
                    <>
                      Faltam <strong className="text-white">{formatDurationClock(remainingMs)}</strong> · Termina às{' '}
                      <strong className="text-sky-300">
                        {targetEndAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </strong>
                    </>
                  )}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    Início:{' '}
                    {new Date(fasting.startedAt).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenEditStart}
                    className="text-[11px] font-bold text-sky-400 hover:text-sky-300 underline"
                  >
                    Ajustar início
                  </button>
                </div>
              </div>
            ) : (
              fasting.lastCompletedMinutes > 0 && (
                <p className="mt-3 text-[11px] text-slate-400 tabular-nums">
                  Último jejum:{' '}
                  <strong className="text-slate-200">
                    {Math.floor(fasting.lastCompletedMinutes / 60)}h {fasting.lastCompletedMinutes % 60}min
                  </strong>
                </p>
              )
            )}

            {editingStart && fasting.isFasting && (
              <form onSubmit={handleSaveStartEdit} className="mt-3 w-full flex flex-wrap gap-2">
                <input
                  type="datetime-local"
                  value={startInput}
                  max={toDatetimeLocalValue(Date.now())}
                  onChange={(e) => setStartInput(e.target.value)}
                  className="flex-1 min-w-[180px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs px-3 py-2 rounded-xl"
                >
                  Aplicar
                </button>
              </form>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-2">Protocolo de Jejum</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {FASTING_PROTOCOLS.map((p) => {
                const active = fasting.protocolHours === p.hours;
                return (
                  <button
                    key={p.hours}
                    type="button"
                    onClick={() => onChangeProtocol(p.hours)}
                    title={p.desc}
                    className={`py-2 px-2 min-h-[42px] rounded-xl border text-center transition ${
                      active
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-extrabold block tabular-nums">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {fasting.isFasting ? (
            <button
              type="button"
              onClick={onStopFast}
              className="w-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-extrabold text-sm py-3 min-h-[48px] rounded-2xl transition flex items-center justify-center gap-2"
            >
              <Square className="w-4 h-4" /> Encerrar Jejum Agora
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStartFast(fasting.protocolHours)}
              className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm py-3 min-h-[48px] rounded-2xl transition flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" /> Iniciar Jejum {fasting.protocolHours}:{24 - fasting.protocolHours}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const FastingMiniClockBadge: React.FC<{
  fasting: FastingState;
  onClick: () => void;
}> = ({ fasting, onClick }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!fasting.isFasting) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [fasting.isFasting]);

  const targetMs = fasting.protocolHours * 3600 * 1000;
  const elapsedMs = fasting.isFasting && fasting.startedAt > 0 ? Math.max(0, nowMs - fasting.startedAt) : 0;
  const hrs = Math.floor(elapsedMs / 3600000);
  const mins = Math.floor((elapsedMs % 3600000) / 60000);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3.5 py-2 min-h-[38px] rounded-xl border transition whitespace-nowrap ${
        fasting.isFasting
          ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
          : 'bg-slate-950/80 border-slate-700 text-slate-200 hover:bg-slate-800'
      }`}
    >
      <Clock className="w-3.5 h-3.5 text-sky-400" />
      <span className="tabular-nums">
        {fasting.isFasting
          ? `Jejum ${hrs}h${String(mins).padStart(2, '0')}m`
          : `Jejum ${fasting.protocolHours}:${24 - fasting.protocolHours}`}
      </span>
    </button>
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
