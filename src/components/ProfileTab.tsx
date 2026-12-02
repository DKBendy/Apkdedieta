import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, HardDrive, Pencil, Upload, UserCog, X } from 'lucide-react';
import { ACTIVITY_OPTIONS, GOAL_CONFIG } from '../data/foods';
import type { BiologicalSex, GoalKey, UserProfile } from '../types/nutriflow';
import { calculateNutritionTargets } from '../utils/calculations';

interface ProfileTabProps {
  profile: UserProfile;
  totalTrackedDays: number;
  totalCustomFoods: number;
  totalFavoriteMeals: number;
  onSaveProfile: (nextProfile: UserProfile) => void;
  onExportBackup: (mode: 'save_and_share' | 'save_only') => void;
  onImportBackupJson: (rawJson: string) => void;
  onRequestResetAll: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  profile,
  totalTrackedDays,
  totalCustomFoods,
  totalFavoriteMeals,
  onSaveProfile,
  onExportBackup,
  onImportBackupJson,
  onRequestResetAll,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(profile.name);
  const [sex, setSex] = useState<BiologicalSex>(profile.sex);
  const [age, setAge] = useState(String(profile.age));
  const [weight, setWeight] = useState(String(profile.weight));
  const [height, setHeight] = useState(String(profile.height));
  const [activity, setActivity] = useState(String(profile.activity));
  const [goal, setGoal] = useState<GoalKey>(profile.goal);
  const [waterTarget, setWaterTarget] = useState(String(profile.waterTarget));

  const syncFormWithProfile = (src: UserProfile) => {
    const calc = calculateNutritionTargets(src);
    setName(src.name);
    setSex(src.sex);
    setAge(String(src.age));
    setWeight(String(src.weight));
    setHeight(String(src.height));
    setActivity(String(src.activity));
    setGoal(src.goal);
    setWaterTarget(String(src.waterTarget || calc.recommendedWater));
  };

  useEffect(() => {
    syncFormWithProfile(profile);
  }, [profile]);

  const numericWeight = Number(weight) || profile.weight || 70;
  const recommendedWater = Math.round((numericWeight * 35) / 50) * 50;
  const currentTargets = calculateNutritionTargets(profile);
  const activityLabel =
    ACTIVITY_OPTIONS.find((opt) => Number(opt.value) === Number(profile.activity))?.label ||
    'Moderadamente Ativo';
  const goalLabel = GOAL_CONFIG[profile.goal]?.badge || GOAL_CONFIG.maintain.badge;

  const handleCancelEdit = () => {
    syncFormWithProfile(profile);
    setIsEditing(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      name: name.trim() || 'Usuário',
      sex,
      age: Number(age) || 18,
      weight: Number(weight) || 82,
      height: Number(height) || 175,
      activity: Number(activity) || 1.55,
      goal,
      waterTarget: Number(waterTarget) || recommendedWater,
    });
    setIsEditing(false);
  };

  return (
    <section className="space-y-6">
      <div className="max-w-3xl mx-auto bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-800 mb-6">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/15 text-emerald-400 p-3 rounded-2xl shrink-0">
              <UserCog className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Seu Perfil e Metas Nutricionais</h2>
              <p className="text-xs text-slate-400">
                {isEditing
                  ? 'Edite suas informações e salve para recalcular suas metas.'
                  : 'Visualização dos seus dados e metas diárias calculadas.'}
              </p>
            </div>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
          )}
        </div>

        {!isEditing ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <span className="text-[11px] font-medium text-slate-400 block">Nome</span>
                <span className="text-sm font-bold text-white mt-0.5 block truncate">{profile.name}</span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <span className="text-[11px] font-medium text-slate-400 block">Sexo / Idade</span>
                <span className="text-sm font-bold text-white mt-0.5 block tabular-nums">
                  {profile.sex === 'female' ? 'Feminino' : 'Masculino'} · {profile.age} anos
                </span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <span className="text-[11px] font-medium text-slate-400 block">Peso Atual</span>
                <span className="text-sm font-bold text-white mt-0.5 block tabular-nums">
                  {Number(profile.weight).toFixed(1)} kg
                </span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                <span className="text-[11px] font-medium text-slate-400 block">Altura</span>
                <span className="text-sm font-bold text-white mt-0.5 block tabular-nums">
                  {profile.height} cm
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] font-medium text-slate-400 block">Nível de Atividade Física</span>
                <span className="text-sm font-bold text-white mt-1 block">{activityLabel}</span>
              </div>
              <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] font-medium text-slate-400 block">Objetivo Atual</span>
                <span className="text-sm font-bold text-emerald-400 mt-1 block">{goalLabel}</span>
              </div>
            </div>

            <div className="bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Metas Diárias Calculadas
                </h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  TMB: {currentTargets.tmb} kcal · GET: {currentTargets.tdee} kcal
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                  <span className="text-[11px] text-slate-400 block">Calorias</span>
                  <span className="text-base font-extrabold text-white tabular-nums">
                    {currentTargets.targetCalories}
                  </span>
                  <span className="text-[10px] text-slate-500 block">kcal/dia</span>
                </div>
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-2.5">
                  <span className="text-[11px] text-slate-400 block">Proteínas</span>
                  <span className="text-base font-extrabold text-rose-400 tabular-nums">
                    {currentTargets.proteinGrams}g
                  </span>
                </div>
                <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5">
                  <span className="text-[11px] text-slate-400 block">Carboidratos</span>
                  <span className="text-base font-extrabold text-amber-400 tabular-nums">
                    {currentTargets.carbGrams}g
                  </span>
                </div>
                <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-xl p-2.5">
                  <span className="text-[11px] text-slate-400 block">Gorduras</span>
                  <span className="text-base font-extrabold text-indigo-400 tabular-nums">
                    {currentTargets.fatGrams}g
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1 bg-sky-500/10 border border-sky-500/25 rounded-xl p-2.5">
                  <span className="text-[11px] text-slate-400 block">Água</span>
                  <span className="text-base font-extrabold text-sky-300 tabular-nums">
                    {currentTargets.waterTarget} ml
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Nome</label>
                <input
                  type="text"
                  required
                  placeholder="Seu nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Sexo Biológico</label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as BiologicalSex)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  <option value="male">Masculino</option>
                  <option value="female">Feminino</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Idade (anos)</label>
                <input
                  type="number"
                  required
                  min={14}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Peso Atual (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  min={25}
                  max={350}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Altura (cm)</label>
                <input
                  type="number"
                  required
                  min={100}
                  max={240}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Nível de Atividade Física</label>
                <select
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  {ACTIVITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">Objetivo</label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as GoalKey)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  {(Object.keys(GOAL_CONFIG) as GoalKey[]).map((key) => (
                    <option key={key} value={key}>
                      {GOAL_CONFIG[key].badge}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-sky-950/35 border border-sky-500/25 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-sky-300 tracking-wide">Meta Diária de Água</h4>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    Recomendado para {numericWeight} kg: {recommendedWater} ml/dia
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWaterTarget(String(recommendedWater))}
                  className="text-xs font-bold text-sky-300 hover:text-sky-200 bg-sky-500/15 border border-sky-400/25 px-3 py-2 min-h-[40px] rounded-xl transition whitespace-nowrap"
                >
                  Usar Recomendada
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Meta de Água (ml por dia)</label>
                <input
                  type="number"
                  required
                  min={500}
                  max={8000}
                  step={50}
                  value={waterTarget}
                  onChange={(e) => setWaterTarget(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-sky-500 outline-none"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onRequestResetAll}
                className="text-xs font-semibold text-rose-400 hover:text-rose-300 px-3 py-2 min-h-[44px] rounded-xl hover:bg-rose-500/10 transition"
              >
                Resetar todos os dados
              </button>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm px-4 py-3 min-h-[44px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
                >
                  <X className="w-4 h-4" /> Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm px-6 py-3 min-h-[44px] rounded-xl transition flex items-center gap-2 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" /> Salvar Perfil e Metas
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      <div className="max-w-3xl mx-auto bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-sky-500/15 text-sky-400 p-3 rounded-2xl shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">Backup e Restauração (.JSON)</h3>
              <p className="text-xs text-slate-400">
                Salve seus dados para não perder ao trocar de celular ou reinstalar o APK.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
            {totalTrackedDays} {totalTrackedDays === 1 ? 'dia' : 'dias'} · {totalCustomFoods} alimentos · {totalFavoriteMeals} favoritos
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onExportBackup('save_and_share')}
            className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Exportar e Compartilhar Backup
          </button>
          <button
            type="button"
            onClick={() => onExportBackup('save_only')}
            className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-700 transition whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-sky-400" /> Só Salvar Arquivo
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 font-bold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap ml-auto"
          >
            <Upload className="w-4 h-4" /> Restaurar Backup (.JSON)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                onImportBackupJson(String(reader.result || ''));
              };
              reader.readAsText(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </section>
  );
};
