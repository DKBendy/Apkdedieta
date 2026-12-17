import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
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
          <div className="w-12 h-12 rounded-2xl border border-emerald-500/35 shrink-0 bg-slate-950 flex items-center justify-center shadow-lg">
            <svg viewBox="0 0 48 48" className="w-8 h-8" fill="none" aria-label="Logo NutriFlow">
              <defs>
                <linearGradient id="onbPulse" x1="8" y1="24" x2="40" y2="24" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#a796ff" />
                  <stop offset="55%" stopColor="#6350f2" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
              <path
                d="M7 25H15L19.5 12L25.5 36L30.5 21L33.5 25H41"
                stroke="url(#onbPulse)"
                strokeWidth="4.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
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
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            {pendingVerificationEmail === null && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-white">Já salvou seus dados na nuvem?</p>
                  <p className="text-[11px] text-slate-400">
                    Entre com sua conta Google para restaurar seu histórico.
                  </p>
                </div>
                {onGoogleSignIn && (
                  <button
                    type="button"
                    disabled={googleSigningIn}
                    onClick={onGoogleSignIn}
                    className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-3.5 py-2 min-h-[40px] rounded-xl transition whitespace-nowrap"
                  >
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>{googleSigningIn ? 'Conectando...' : 'Entrar com Google'}</span>
                  </button>
                )}
              </div>
            )}

            {onEmailSignIn && pendingVerificationEmail === null && (
              <div className="pt-1 border-t border-slate-800/70 flex justify-center sm:justify-start">
                <button
                  type="button"
                  disabled={googleSigningIn}
                  onClick={() => setShowEmailAuth((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200 py-0.5 transition"
                >
                  <span>Outras opções de entrada (e-mail e senha)</span>
                  {showEmailAuth ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}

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
            className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] text-white font-extrabold text-sm py-3.5 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
          >
            <span>Começar a usar o NutriFlow</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
