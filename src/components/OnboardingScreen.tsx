import React, { useMemo, useState } from 'react';
import { ArrowRight, Mail, Sparkles } from 'lucide-react';
import { ACTIVITY_OPTIONS, GOAL_CONFIG } from '../data/foods';
import type { BiologicalSex, GoalKey, UserProfile } from '../types/nutriflow';
import { calculateNutritionTargets } from '../utils/calculations';
import { EmailAuthPanel } from './EmailAuthPanel';
import { ThemedSelect } from './ThemedPickers';

interface OnboardingScreenProps {
  onComplete: (profile: UserProfile) => void;
  onGoogleSignIn?: () => void;
  onEmailSignIn?: (email: string, password: string) => void | Promise<void>;
  onEmailSignUp?: (email: string, password: string, displayName?: string) => void | Promise<void>;
  onCheckEmailVerified?: () => void | Promise<void>;
  onResendVerification?: () => void | Promise<void>;
  onSendPasswordReset?: (email: string) => void | Promise<void>;
  onSignOutPending?: () => void | Promise<void>;
  pendingVerificationEmail?: string | null;
  googleSigningIn?: boolean;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onComplete,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onCheckEmailVerified,
  onResendVerification,
  onSendPasswordReset,
  onSignOutPending,
  pendingVerificationEmail = null,
  googleSigningIn = false,
}) => {
  const [name, setName] = useState('');
  const [sex, setSex] = useState<BiologicalSex>('male');
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');
  const [activity, setActivity] = useState('1.55');
  const [goal, setGoal] = useState<GoalKey>('maintain');
  const [showEmailAuth, setShowEmailAuth] = useState(false);

  const previewTargets = useMemo(() => {
    const w = Number(weight);
    const h = Number(height);
    const a = Number(age);
    if (!w || !h || !a) return null;
    return calculateNutritionTargets({
      name: name.trim() || 'Usuário',
      sex,
      age: a,
      weight: w,
      height: h,
      activity: Number(activity) || 1.55,
      goal,
      waterTarget: 0,
    });
  }, [name, sex, age, weight, height, activity, goal]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWeight = Math.max(25, Math.min(350, Number(weight) || 70));
    const parsedHeight = Math.max(100, Math.min(240, Number(height) || 170));
    const parsedAge = Math.max(14, Math.min(100, Number(age) || 25));
    const parsedActivity = Number(activity) || 1.55;
    const calc = calculateNutritionTargets({
      name: name.trim() || 'Usuário',
      sex,
      age: parsedAge,
      weight: parsedWeight,
      height: parsedHeight,
      activity: parsedActivity,
      goal,
      waterTarget: 0,
    });

    onComplete({
      name: name.trim() || 'Usuário',
      sex,
      age: parsedAge,
      weight: parsedWeight,
      height: parsedHeight,
      activity: parsedActivity,
      goal,
      waterTarget: calc.recommendedWater,
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center gap-3.5 pb-5 border-b border-slate-800">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border border-emerald-500/35 shrink-0 bg-slate-950">
            <img src="/pwa-512x512.png" alt="Logo NutriFlow" className="w-full h-full object-cover" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white tracking-tight">
              Bem-vindo ao Nutri<span className="text-emerald-400">Flow</span>
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Informe seus dados iniciais para calcularmos suas metas diárias.
            </p>
          </div>
        </div>

        {(onGoogleSignIn || onEmailSignIn) && (
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-white">Já salvou seus dados na nuvem?</p>
                <p className="text-[11px] text-slate-400">
                  Entre com E-mail/Senha ou Google para restaurar seu histórico.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onEmailSignIn && pendingVerificationEmail === null && (
                  <button
                    type="button"
                    disabled={googleSigningIn}
                    onClick={() => setShowEmailAuth((v) => !v)}
                    className={`inline-flex items-center gap-1.5 font-bold text-xs px-3 py-2 min-h-[40px] rounded-xl border transition whitespace-nowrap ${
                      showEmailAuth
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>E-mail e Senha</span>
                  </button>
                )}
                {onGoogleSignIn && pendingVerificationEmail === null && (
                  <button
                    type="button"
                    disabled={googleSigningIn}
                    onClick={onGoogleSignIn}
                    className="bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white font-bold text-xs px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-700 transition whitespace-nowrap"
                  >
                    {googleSigningIn ? 'Conectando...' : 'Entrar com Google'}
                  </button>
                )}
              </div>
            </div>

            {(showEmailAuth || pendingVerificationEmail !== null) &&
              onEmailSignIn &&
              onEmailSignUp &&
              onCheckEmailVerified &&
              onResendVerification &&
              onSendPasswordReset &&
              onSignOutPending && (
                <EmailAuthPanel
                  busy={googleSigningIn}
                  pendingVerificationEmail={pendingVerificationEmail}
                  defaultName={name}
                  onEmailSignIn={onEmailSignIn}
                  onEmailSignUp={onEmailSignUp}
                  onCheckEmailVerified={onCheckEmailVerified}
                  onResendVerification={onResendVerification}
                  onSendPasswordReset={onSendPasswordReset}
                  onSignOutPending={onSignOutPending}
                />
              )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Seu Nome</label>
              <input
                type="text"
                required
                placeholder="Ex: Maria Silva"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Sexo Biológico</label>
              <ThemedSelect
                title="Sexo Biológico"
                ariaLabel="Sexo Biológico"
                value={sex}
                onChange={(val) => setSex(val as BiologicalSex)}
                options={[
                  { value: 'male', label: 'Masculino' },
                  { value: 'female', label: 'Feminino' },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Idade</label>
              <input
                type="number"
                required
                min={14}
                max={100}
                placeholder="Ex: 28"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Peso (kg)</label>
              <input
                type="number"
                step="0.1"
                required
                min={25}
                max={350}
                placeholder="Ex: 72.5"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Altura (cm)</label>
              <input
                type="number"
                required
                min={100}
                max={240}
                placeholder="Ex: 170"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Nível de Atividade Física</label>
            <ThemedSelect
              title="Nível de Atividade Física"
              ariaLabel="Nível de Atividade Física"
              value={activity}
              onChange={setActivity}
              options={ACTIVITY_OPTIONS.map((opt) => ({
                value: String(opt.value),
                label: opt.label,
              }))}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Qual seu objetivo?</label>
            <ThemedSelect
              title="Qual seu objetivo?"
              ariaLabel="Qual seu objetivo?"
              value={goal}
              onChange={(val) => setGoal(val as GoalKey)}
              options={(Object.keys(GOAL_CONFIG) as GoalKey[]).map((key) => ({
                value: key,
                label: GOAL_CONFIG[key].badge,
                sublabel: GOAL_CONFIG[key].label,
              }))}
              className="bg-emerald-500/10 border-emerald-500/35 text-emerald-300 font-bold"
            />
          </div>

          {previewTargets && (
            <div className="bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Sua meta estimada:</span>
              </div>
              <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                <span className="text-white">{previewTargets.targetCalories} kcal/dia</span>
                <span className="text-slate-600">·</span>
                <span className="text-sky-300">{previewTargets.recommendedWater} ml água</span>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm py-3.5 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
          >
            <span>Começar a usar o NutriFlow</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
