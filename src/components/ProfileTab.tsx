import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  HardDrive,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sliders,
  Trophy,
  Upload,
  UserCog,
  X,
} from 'lucide-react';
import { ACTIVITY_OPTIONS, GOAL_CONFIG } from '../data/foods';
import type { BiologicalSex, BottleSizeMl, FeedbackCallback, GoalKey, UserProfile } from '../types/nutriflow';
import {
  BOTTLE_SIZE_OPTIONS,
  calculateNutritionTargets,
  getBmiClassification,
  normalizeBottleSizeMl,
  type ConsistencyAchievement,
} from '../utils/calculations';
import { ApkUpdateCard } from './ApkUpdateCard';
import { ThemedSelect } from './ThemedPickers';

export interface CloudAccountInfo {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
}

export type CloudSyncStatus = 'local' | 'connecting' | 'syncing' | 'synced' | 'error';

interface ProfileTabProps {
  profile: UserProfile;
  achievements: ConsistencyAchievement[];
  totalTrackedDays: number;
  totalCustomFoods: number;
  totalFavoriteMeals: number;
  cloudUser: CloudAccountInfo | null;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError?: string | null;
  cloudLastSyncedLabel?: string;
  cloudAuthBusy: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onForceCloudSync: () => void;
  onSaveProfile: (nextProfile: UserProfile) => void;
  onExportBackup: (mode: 'save_and_share' | 'save_only') => void;
  onImportBackupJson: (rawJson: string) => void;
  autoBackupEnabled: boolean;
  lastAutoBackupAt: number;
  onToggleAutoBackup: (enabled: boolean) => void;
  onDownloadAutoBackup: () => void;
  onRestoreAutoBackup: () => void;
  onOpenAchievements?: () => void;
  onRequestResetAll: () => void;
  onFeedback?: FeedbackCallback;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  profile,
  achievements,
  totalTrackedDays,
  totalCustomFoods,
  totalFavoriteMeals,
  cloudUser,
  cloudSyncStatus,
  cloudSyncError,
  cloudLastSyncedLabel,
  cloudAuthBusy,
  onGoogleSignIn,
  onGoogleSignOut,
  onForceCloudSync,
  onSaveProfile,
  onExportBackup,
  onImportBackupJson,
  autoBackupEnabled,
  lastAutoBackupAt,
  onToggleAutoBackup,
  onDownloadAutoBackup,
  onRestoreAutoBackup,
  onOpenAchievements,
  onRequestResetAll,
  onFeedback,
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
  const [bottleSizeMl, setBottleSizeMl] = useState<BottleSizeMl>(() => normalizeBottleSizeMl(profile.bottleSizeMl));
  const [manualTargetsEnabled, setManualTargetsEnabled] = useState(Boolean(profile.manualTargetsEnabled));
  const [manualCalories, setManualCalories] = useState(String(profile.manualCalories || ''));
  const [manualProtein, setManualProtein] = useState(String(profile.manualProtein || ''));
  const [manualCarbs, setManualCarbs] = useState(String(profile.manualCarbs || ''));
  const [manualFat, setManualFat] = useState(String(profile.manualFat || ''));

  const syncFormWithProfile = (src: UserProfile) => {
    const autoCalc = calculateNutritionTargets({ ...src, manualTargetsEnabled: false });
    setName(src.name);
    setSex(src.sex);
    setAge(String(src.age));
    setWeight(String(src.weight));
    setHeight(String(src.height));
    setActivity(String(src.activity));
    setGoal(src.goal);
    setWaterTarget(String(src.waterTarget || autoCalc.recommendedWater));
    setBottleSizeMl(normalizeBottleSizeMl(src.bottleSizeMl));
    setManualTargetsEnabled(Boolean(src.manualTargetsEnabled));
    setManualCalories(String(src.manualCalories || autoCalc.targetCalories));
    setManualProtein(String(src.manualProtein || autoCalc.proteinGrams));
    setManualCarbs(String(src.manualCarbs || autoCalc.carbGrams));
    setManualFat(String(src.manualFat || autoCalc.fatGrams));
  };

  useEffect(() => {
    syncFormWithProfile(profile);
  }, [profile]);

  const numericWeight = Number(weight) || profile.weight || 70;
  const recommendedWater = Math.round((numericWeight * 35) / 50) * 50;
  const autoPreviewTargets = calculateNutritionTargets({
    ...profile,
    sex,
    age: Number(age) || profile.age || 25,
    weight: numericWeight,
    height: Number(height) || profile.height || 170,
    activity: Number(activity) || profile.activity || 1.55,
    goal,
    manualTargetsEnabled: false,
  });
  const currentTargets = calculateNutritionTargets(profile);
  const manualKcalFromMacros =
    Math.round((Number(manualProtein) || 0) * 4 + (Number(manualCarbs) || 0) * 4 + (Number(manualFat) || 0) * 9);
  const activityLabel =
    ACTIVITY_OPTIONS.find((opt) => Number(opt.value) === Number(profile.activity))?.label ||
    'Moderadamente Ativo';
  const goalLabel = GOAL_CONFIG[profile.goal]?.badge || GOAL_CONFIG.maintain.badge;

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const heightMeters = (Number(profile.height) || 170) / 100;
  const bmiValue = (Number(profile.weight) || 70) / Math.max(0.5, heightMeters * heightMeters);
  const bmiInfo = getBmiClassification(bmiValue);
  const idealMinWeight = (18.5 * heightMeters * heightMeters).toFixed(1);
  const idealMaxWeight = (24.9 * heightMeters * heightMeters).toFixed(1);
  const bmiGaugePercent = Math.min(96, Math.max(4, ((bmiValue - 15) / 25) * 100));

  const handleCancelEdit = () => {
    syncFormWithProfile(profile);
    setIsEditing(false);
  };

  const handleRevertManualToAuto = () => {
    const cleanProfile: UserProfile = {
      ...profile,
      manualTargetsEnabled: false,
    };
    delete cleanProfile.manualCalories;
    delete cleanProfile.manualProtein;
    delete cleanProfile.manualCarbs;
    delete cleanProfile.manualFat;
    onSaveProfile(cleanProfile);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeAge = Math.max(14, Math.min(100, Math.round(Number(age) || profile.age || 25)));
    const safeWeight = Math.max(25, Math.min(350, Math.round((Number(weight) || profile.weight || 70) * 10) / 10));
    const safeHeight = Math.max(100, Math.min(240, Math.round(Number(height) || profile.height || 170)));
    const safeActivity = Math.max(1.0, Math.min(2.5, Number(activity) || profile.activity || 1.55));
    const fallbackWater = Math.round((safeWeight * 35) / 50) * 50;
    const safeWaterTarget = Math.max(300, Math.min(15000, Math.round(Number(waterTarget) || fallbackWater)));

    const nextProfile: UserProfile = {
      ...profile,
      name: name.trim().slice(0, 80) || 'Usuário',
      sex,
      age: safeAge,
      weight: safeWeight,
      height: safeHeight,
      activity: safeActivity,
      goal,
      waterTarget: safeWaterTarget,
      bottleSizeMl: normalizeBottleSizeMl(bottleSizeMl),
      manualTargetsEnabled,
    };

    if (manualTargetsEnabled) {
      nextProfile.manualCalories = Math.max(
        600,
        Math.min(12000, Math.round(Number(manualCalories) || autoPreviewTargets.targetCalories)),
      );
      nextProfile.manualProtein = Math.max(
        20,
        Math.min(600, Math.round(Number(manualProtein) || autoPreviewTargets.proteinGrams)),
      );
      nextProfile.manualCarbs = Math.max(
        0,
        Math.min(1200, Math.round(Number(manualCarbs) || autoPreviewTargets.carbGrams)),
      );
      nextProfile.manualFat = Math.max(
        10,
        Math.min(500, Math.round(Number(manualFat) || autoPreviewTargets.fatGrams)),
      );
    } else {
      delete nextProfile.manualCalories;
      delete nextProfile.manualProtein;
      delete nextProfile.manualCarbs;
      delete nextProfile.manualFat;
    }

    onSaveProfile(nextProfile);
    setIsEditing(false);
  };

  const lastAutoBackupText = lastAutoBackupAt
    ? new Date(lastAutoBackupAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Aguardando primeiro ciclo';

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-7 bg-slate-900 rounded-3xl p-4 sm:p-7 border border-slate-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-800 mb-6">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-500/15 text-emerald-400 p-3 rounded-2xl shrink-0">
                <UserCog className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-white">Seu Perfil e Metas</h2>
                <p className="text-xs text-slate-400">
                  {isEditing
                    ? 'Edite suas informações e salve para atualizar suas metas.'
                    : currentTargets.isManualMacros
                      ? 'Resumo dos seus dados com metas manuais ativas.'
                      : 'Resumo dos seus dados e cálculo diário automático.'}
                </p>
              </div>
            </div>

            {!isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>
            )}
          </div>

          {!isEditing ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2 sm:col-span-1 bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5">
                  <span className="text-[11px] font-medium text-slate-400 block">Nome</span>
                  <span className="text-sm font-bold text-white mt-0.5 block break-words">{profile.name}</span>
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
                  <span className="text-[11px] font-medium text-slate-400 block">Nível de Atividade</span>
                  <span className="text-sm font-bold text-white mt-1 block">{activityLabel}</span>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
                  <span className="text-[11px] font-medium text-slate-400 block">Objetivo Atual</span>
                  <span className="text-sm font-bold text-emerald-400 mt-1 block">{goalLabel}</span>
                </div>
              </div>

              <div className="bg-slate-950/80 border border-sky-500/25 rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-sky-300">Tamanho da minha garrafa</h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Usado no atalho +1 garrafa da aba Hoje para estimar sua água.
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-white tabular-nums">
                    {normalizeBottleSizeMl(profile.bottleSizeMl)} ml
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Tamanho da minha garrafa"
                  className="grid grid-cols-3 gap-2"
                >
                  {BOTTLE_SIZE_OPTIONS.map((size) => {
                    const selected = normalizeBottleSizeMl(profile.bottleSizeMl) === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          onSaveProfile({
                            ...profile,
                            bottleSizeMl: size,
                          })
                        }
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-extrabold tabular-nums transition ${
                          selected
                            ? 'bg-sky-400 text-slate-950 border-sky-300'
                            : 'bg-slate-900 text-slate-200 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        {size} ml
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-bold text-emerald-400">
                      {currentTargets.isManualMacros ? 'Metas Diárias Manuais' : 'Metas Diárias Calculadas'}
                    </h3>
                    {currentTargets.isManualMacros && (
                      <button
                        type="button"
                        onClick={handleRevertManualToAuto}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:text-sky-200 bg-sky-500/15 border border-sky-500/30 px-2.5 min-h-[34px] rounded-lg transition"
                      >
                        <RotateCcw className="w-3 h-3" /> Voltar ao automático
                      </button>
                    )}
                  </div>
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
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                    <span className="text-[11px] text-slate-400 block">Proteínas</span>
                    <span className="text-base font-extrabold text-fuchsia-300 tabular-nums">
                      {currentTargets.proteinGrams}g
                    </span>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                    <span className="text-[11px] text-slate-400 block">Carboidratos</span>
                    <span className="text-base font-extrabold text-amber-400 tabular-nums">
                      {currentTargets.carbGrams}g
                    </span>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                    <span className="text-[11px] text-slate-400 block">Gorduras</span>
                    <span className="text-base font-extrabold text-teal-400 tabular-nums">
                      {currentTargets.fatGrams}g
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 bg-slate-900 border border-slate-800 rounded-xl p-2.5">
                    <span className="text-[11px] text-slate-400 block">Água</span>
                    <span className="text-base font-extrabold text-sky-400 tabular-nums">
                      {currentTargets.waterTarget} ml
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-sky-400 shrink-0" />
                    <h3 className="text-xs font-bold text-white">Índice de Massa Corporal (IMC)</h3>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${bmiInfo.cls}`}>
                    {bmiInfo.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-2xl font-black text-white tabular-nums">
                    {bmiValue.toFixed(1)}{' '}
                    <span className="text-xs font-semibold text-slate-400">kg/m²</span>
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    Faixa saudável OMS ({profile.height} cm):{' '}
                    <strong className="text-slate-200">
                      {idealMinWeight} a {idealMaxWeight} kg
                    </strong>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="relative h-2.5 rounded-full overflow-hidden flex bg-slate-900">
                    <div className="h-full bg-sky-400" style={{ width: '18.5%' }} />
                    <div className="h-full bg-emerald-500" style={{ width: '26.5%' }} />
                    <div className="h-full bg-amber-400" style={{ width: '20%' }} />
                    <div className="h-full bg-orange-500" style={{ width: '17.5%' }} />
                    <div className="h-full bg-rose-500" style={{ width: '17.5%' }} />
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-4 bg-white rounded-sm border-2 border-slate-950 shadow"
                      style={{ left: `${bmiGaugePercent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                    <span>&lt;18,5 Abaixo</span>
                    <span>18,5–24,9 Normal</span>
                    <span>25–29,9 Sobrepeso</span>
                    <span>30+ Obesidade</span>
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
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">Objetivo</label>
                  <ThemedSelect
                    title="Objetivo"
                    ariaLabel="Objetivo"
                    value={goal}
                    onChange={(val) => setGoal(val as GoalKey)}
                    options={(Object.keys(GOAL_CONFIG) as GoalKey[]).map((key) => ({
                      value: key,
                      label: GOAL_CONFIG[key].badge,
                      sublabel: GOAL_CONFIG[key].label,
                    }))}
                  />
                </div>
              </div>

              <div className="bg-slate-950/80 border border-emerald-500/25 rounded-2xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Metas de Calorias e Macronutrientes</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      Automático para seu perfil: {autoPreviewTargets.targetCalories} kcal · P:{' '}
                      {autoPreviewTargets.proteinGrams}g · C: {autoPreviewTargets.carbGrams}g · G:{' '}
                      {autoPreviewTargets.fatGrams}g
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setManualTargetsEnabled(false)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                        !manualTargetsEnabled
                          ? 'bg-emerald-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Automático
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setManualTargetsEnabled(true);
                        if (!manualCalories) setManualCalories(String(autoPreviewTargets.targetCalories));
                        if (!manualProtein) setManualProtein(String(autoPreviewTargets.proteinGrams));
                        if (!manualCarbs) setManualCarbs(String(autoPreviewTargets.carbGrams));
                        if (!manualFat) setManualFat(String(autoPreviewTargets.fatGrams));
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                        manualTargetsEnabled
                          ? 'bg-emerald-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>

                {manualTargetsEnabled ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          Calorias (kcal)
                        </label>
                        <input
                          type="number"
                          min={600}
                          max={12000}
                          required
                          value={manualCalories}
                          onChange={(e) => setManualCalories(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[42px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-rose-300 mb-1">
                          Proteína (g)
                        </label>
                        <input
                          type="number"
                          min={20}
                          max={600}
                          required
                          value={manualProtein}
                          onChange={(e) => setManualProtein(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[42px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-rose-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-amber-300 mb-1">
                          Carboidratos (g)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1200}
                          required
                          value={manualCarbs}
                          onChange={(e) => setManualCarbs(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[42px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-amber-500 outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-teal-300 mb-1">
                          Gorduras (g)
                        </label>
                        <input
                          type="number"
                          min={10}
                          max={500}
                          required
                          value={manualFat}
                          onChange={(e) => setManualFat(e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[42px] text-sm font-bold text-white tabular-nums focus:ring-2 focus:ring-teal-500 outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 tabular-nums">
                        Soma dos macros: <strong className="text-slate-200">{manualKcalFromMacros} kcal</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setManualTargetsEnabled(false);
                          setManualCalories(String(autoPreviewTargets.targetCalories));
                          setManualProtein(String(autoPreviewTargets.proteinGrams));
                          setManualCarbs(String(autoPreviewTargets.carbGrams));
                          setManualFat(String(autoPreviewTargets.fatGrams));
                        }}
                        className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-bold transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Voltar ao cálculo automático
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    O aplicativo ajusta automaticamente suas calorias e macros conforme peso, idade, objetivo e nível de atividade.
                  </p>
                )}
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
                <div>
                  <span className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Tamanho da minha garrafa
                  </span>
                  <div
                    role="group"
                    aria-label="Tamanho da minha garrafa"
                    className="grid grid-cols-3 gap-2"
                  >
                    {BOTTLE_SIZE_OPTIONS.map((size) => {
                      const selected = bottleSizeMl === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setBottleSizeMl(size)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-extrabold tabular-nums transition ${
                            selected
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          {size} ml
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm px-4 py-3 min-h-[44px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
                >
                  <X className="w-4 h-4" /> Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm px-6 py-3 min-h-[44px] rounded-xl transition flex items-center gap-2 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" /> Salvar Perfil e Metas
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Coluna Direita: Conta Google + Backup Local + APK + Resumo de Conquistas */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* Conta Google e Sincronização na Nuvem */}
          <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-4 min-w-0">
            <div className="flex items-start gap-3">
              <div
                className={`p-3 rounded-2xl shrink-0 ${
                  cloudUser
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {cloudUser ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-extrabold text-white">Conta na Nuvem e Sincronização</h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  {cloudUser
                    ? 'Seus dados ficam salvos na sua conta e sincronizam automaticamente.'
                    : 'Entre com sua conta Google para manter seus registros salvos e sincronizados na nuvem.'}
                </p>
              </div>
            </div>

            {cloudUser ? (
              <div className="space-y-3">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 flex items-center gap-3">
                  {cloudUser.photoURL ? (
                    <img
                      src={cloudUser.photoURL}
                      alt={cloudUser.displayName || 'Conta conectada'}
                      className="w-10 h-10 rounded-full object-cover border border-emerald-500/40 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-300 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {(cloudUser.displayName || cloudUser.email || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-white truncate">
                      {cloudUser.displayName || profile.name || 'Conta conectada'}
                    </p>
                    <p className="text-xs text-slate-400 truncate">{cloudUser.email}</p>
                    <p
                      className={`text-[11px] font-semibold mt-1 ${
                        cloudSyncStatus === 'error' ? 'text-amber-300' : 'text-emerald-400'
                      }`}
                    >
                      {cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'
                        ? 'Sincronizando alterações...'
                        : cloudSyncStatus === 'error'
                          ? 'Sincronização pendente (modo local ativo)'
                          : cloudLastSyncedLabel
                            ? `Sincronizado na nuvem · ${cloudLastSyncedLabel}`
                            : 'Sincronizado na nuvem'}
                    </p>
                  </div>
                </div>

                {cloudSyncStatus === 'error' && cloudSyncError && (
                  <div className="bg-amber-950/40 border border-amber-500/30 rounded-xl px-3.5 py-2.5 text-[11px] text-amber-200 leading-relaxed">
                    {cloudSyncError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={cloudAuthBusy || cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting'}
                    onClick={onForceCloudSync}
                    className={`inline-flex items-center justify-center gap-2 disabled:opacity-60 border font-bold text-xs px-4 py-3 min-h-[44px] rounded-xl transition whitespace-nowrap ${
                      cloudSyncStatus === 'error'
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-500/40'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/35'
                    }`}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${
                        cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>{cloudSyncStatus === 'error' ? 'Tentar novamente' : 'Sincronizar Agora'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={cloudAuthBusy}
                    onClick={onGoogleSignOut}
                    className="inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 font-bold text-xs px-4 py-3 min-h-[44px] rounded-xl transition whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4 text-slate-400" />
                    <span>Sair da Conta</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={cloudAuthBusy}
                  onClick={onGoogleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2.5 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-4 py-3 min-h-[44px] rounded-xl transition whitespace-nowrap"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  <span>{cloudAuthBusy ? 'Conectando ao Google...' : 'Entrar com Google'}</span>
                </button>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Ao entrar, seus dados deste aparelho são combinados e salvos com segurança na sua conta Google.
                </p>
              </div>
            )}
          </div>

          {/* Backup e Restauração (.JSON) */}
          <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-4 min-w-0">
            <div className="flex items-start gap-3">
              <div className="bg-sky-500/15 text-sky-400 p-3 rounded-2xl shrink-0">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">Backup e Restauração (.JSON)</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Salve seus dados para não perder ao trocar de celular ou reinstalar o APK.
                </p>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums block mt-2">
                  {totalTrackedDays} {totalTrackedDays === 1 ? 'dia' : 'dias'} · {totalCustomFoods} alimentos · {totalFavoriteMeals} favoritos
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onExportBackup('save_and_share')}
                className="w-full inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-3 min-h-[44px] rounded-xl transition whitespace-nowrap"
              >
                <Download className="w-4 h-4" /> Exportar e Compartilhar Backup
              </button>
              <button
                type="button"
                onClick={() => onExportBackup('save_only')}
                className="w-full inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs px-4 py-3 min-h-[44px] rounded-xl border border-slate-700 transition whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-sky-400" /> Só Salvar Arquivo
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 font-bold text-xs px-4 py-3 min-h-[44px] rounded-xl transition whitespace-nowrap"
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

            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">Backup Automático Semanal</p>
                    <p className="text-[11px] text-slate-400 tabular-nums truncate">
                      Último salvo: {lastAutoBackupText}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoBackupEnabled}
                  onClick={() => onToggleAutoBackup(!autoBackupEnabled)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${
                    autoBackupEnabled
                      ? 'bg-emerald-500 text-white border-emerald-400'
                      : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                  }`}
                >
                  {autoBackupEnabled ? 'Ativo' : 'Desligado'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onDownloadAutoBackup}
                  className="inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700 font-bold text-xs px-3 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> Baixar Auto-Backup
                </button>
                <button
                  type="button"
                  onClick={onRestoreAutoBackup}
                  disabled={!lastAutoBackupAt}
                  className="inline-flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-200 border border-slate-700 font-bold text-xs px-3 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-400" /> Restaurar Auto-Backup
                </button>
              </div>
            </div>
          </div>

          <ApkUpdateCard variant="full" onFeedback={onFeedback} />

          {/* Resumo compacto de Conquistas (detalhes completos em Evolução) */}
          <div className="bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-amber-500/15 text-amber-400 p-2.5 rounded-2xl shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-white">Desafios e Medalhas</h3>
                <p className="text-xs text-amber-300 font-bold tabular-nums mt-0.5">
                  {unlockedCount} de {achievements.length} conquistadas
                </p>
              </div>
            </div>
            {onOpenAchievements && (
              <button
                type="button"
                onClick={onOpenAchievements}
                className="inline-flex items-center gap-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/35 font-bold text-xs px-3.5 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
              >
                <span>Ver em Evolução</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Zona de perigo separada no fim */}
      <div className="bg-rose-950/20 rounded-3xl p-5 sm:p-6 border border-rose-500/30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="bg-rose-500/15 text-rose-400 p-2.5 rounded-2xl shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-rose-200">Zona de Perigo</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Apague todos os registros locais deste dispositivo caso queira recomeçar do zero.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRequestResetAll}
          className="inline-flex items-center justify-center gap-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-bold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
        >
          Resetar todos os dados
        </button>
      </div>
    </section>
  );
};
