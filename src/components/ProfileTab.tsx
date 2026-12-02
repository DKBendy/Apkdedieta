import React, { useEffect, useState } from 'react';
import { CheckCircle2, UserCog } from 'lucide-react';
import { ACTIVITY_OPTIONS, GOAL_CONFIG } from '../data/foods';
import type { BiologicalSex, GoalKey, UserProfile } from '../types/nutriflow';
import { calculateNutritionTargets } from '../utils/calculations';

interface ProfileTabProps {
  profile: UserProfile;
  onSaveProfile: (nextProfile: UserProfile) => void;
  onRequestResetAll: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  profile,
  onSaveProfile,
  onRequestResetAll,
}) => {
  const [name, setName] = useState(profile.name);
  const [sex, setSex] = useState<BiologicalSex>(profile.sex);
  const [age, setAge] = useState(String(profile.age));
  const [weight, setWeight] = useState(String(profile.weight));
  const [height, setHeight] = useState(String(profile.height));
  const [activity, setActivity] = useState(String(profile.activity));
  const [goal, setGoal] = useState<GoalKey>(profile.goal);
  const [waterTarget, setWaterTarget] = useState(String(profile.waterTarget));

  useEffect(() => {
    const calc = calculateNutritionTargets(profile);
    setName(profile.name);
    setSex(profile.sex);
    setAge(String(profile.age));
    setWeight(String(profile.weight));
    setHeight(String(profile.height));
    setActivity(String(profile.activity));
    setGoal(profile.goal);
    setWaterTarget(String(profile.waterTarget || calc.recommendedWater));
  }, [profile]);

  const numericWeight = Number(weight) || profile.weight || 70;
  const recommendedWater = Math.round((numericWeight * 35) / 50) * 50;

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
  };

  return (
    <section className="space-y-6">
      <div className="max-w-3xl mx-auto bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-800">
        <div className="flex items-center gap-3 pb-5 border-b border-slate-800 mb-6">
          <div className="bg-emerald-500/15 text-emerald-400 p-3 rounded-2xl shrink-0">
            <UserCog className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Seu Perfil e Metas Nutricionais</h2>
            <p className="text-xs text-slate-400">
              Seus dados calculam automaticamente sua TMB, calorias, macros e meta de água.
            </p>
          </div>
        </div>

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
            <button
              type="submit"
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm px-6 py-3 min-h-[44px] rounded-xl transition flex items-center gap-2 whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" /> Salvar Perfil e Metas
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};
