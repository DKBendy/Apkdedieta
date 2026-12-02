import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Calculator, Download, Droplets, FileCode, FileText, Flame, Image as ImageIcon, Share2, Sparkles } from 'lucide-react';
import { ACTIVITY_OPTIONS, GOAL_CONFIG } from '../data/foods';
import type { BiologicalSex, ExportActionMode, GoalKey, UserProfile } from '../types/nutriflow';
import { calculateNutritionTargets, formatDateBR, getBmiClassification, getTodayISO } from '../utils/calculations';
import { exportNutritionPdf, exportNutritionPng, exportNutritionTxt, type ReportExportSummary } from '../utils/exportFiles';

interface BmiReportTabProps {
  profile: UserProfile;
  onFeedback: (title: string, message: string) => void;
}

export const BmiReportTab: React.FC<BmiReportTabProps> = ({ profile, onFeedback }) => {
  const [name, setName] = useState(profile.name);
  const [weight, setWeight] = useState(String(profile.weight));
  const [height, setHeight] = useState(String(profile.height));
  const [age, setAge] = useState(String(profile.age));
  const [sex, setSex] = useState<BiologicalSex>(profile.sex);
  const [activity, setActivity] = useState(String(profile.activity));
  const [goal, setGoal] = useState<GoalKey>(profile.goal);
  const [exportingType, setExportingType] = useState<'png' | 'pdf' | null>(null);
  const [exportMode, setExportMode] = useState<ExportActionMode>('save_and_share');

  useEffect(() => {
    setName(profile.name);
    setWeight(String(profile.weight));
    setHeight(String(profile.height));
    setAge(String(profile.age));
    setSex(profile.sex);
    setActivity(String(profile.activity));
    setGoal(profile.goal);
  }, [profile]);

  const report = useMemo(() => {
    const cleanName = (name || 'Paciente').trim();
    const w = Math.max(25, Number(weight) || 70);
    const hCm = Math.max(100, Number(height) || 170);
    const a = Math.max(14, Number(age) || 25);
    const act = Number(activity) || 1.375;

    const hM = hCm / 100;
    const bmi = Math.round((w / (hM * hM)) * 10) / 10;
    const bmiClass = getBmiClassification(bmi);
    const minIdeal = (18.5 * hM * hM).toFixed(1);
    const maxIdeal = (24.9 * hM * hM).toFixed(1);

    const calc = calculateNutritionTargets({
      name: cleanName,
      weight: w,
      height: hCm,
      age: a,
      sex,
      activity: act,
      goal,
      waterTarget: 0,
    });

    const waterMl = calc.recommendedWater;
    const waterL = (waterMl / 1000).toFixed(2).replace('.', ',');
    const cups = Math.round(waterMl / 250);
    const pointerPct = Math.min(96, Math.max(4, ((bmi - 12) / (40 - 12)) * 100));

    const pKcal = calc.proteinGrams * 4;
    const cKcal = calc.carbGrams * 4;
    const fKcal = calc.fatGrams * 9;
    const totKcal = Math.max(1, calc.targetCalories);

    return {
      cleanName,
      w,
      hCm,
      a,
      bmi,
      bmiClass,
      minIdeal,
      maxIdeal,
      calc,
      waterMl,
      waterL,
      cups,
      pointerPct,
      pKcal,
      cKcal,
      fKcal,
      pPct: Math.round((pKcal / totKcal) * 100),
      cPct: Math.round((cKcal / totKcal) * 100),
      fPct: Math.round((fKcal / totKcal) * 100),
    };
  }, [name, weight, height, age, sex, activity, goal]);

  const exportSummary: ReportExportSummary = {
    name: report.cleanName,
    weightText: `${report.w.toFixed(1)} kg`,
    heightText: `${report.hCm} cm`,
    ageText: `${report.a} anos`,
    idealWeightText: `${report.minIdeal} - ${report.maxIdeal} kg`,
    bmiValue: report.bmi.toFixed(1),
    bmiLabel: report.bmiClass.label,
    bmiPointerPct: report.pointerPct,
    goalBadge: report.calc.goalCfg.badge,
    targetCalories: String(report.calc.targetCalories),
    metabolicDetails: `TMB Basal: ${report.calc.tmb} kcal · Gasto Total: ${report.calc.tdee} kcal`,
    waterText: `${report.waterL} L (${report.waterMl} ml)`,
    waterLitresText: `${report.waterL} L`,
    waterMlText: `${report.waterMl} ml`,
    waterCupsText: `Equivale a ~${report.cups} copos de 250 ml ao longo do dia`,
    proteinText: `${report.calc.proteinGrams}g (${report.pKcal} kcal · ${report.pPct}%)`,
    carbsText: `${report.calc.carbGrams}g (${report.cKcal} kcal · ${report.cPct}%)`,
    fatText: `${report.calc.fatGrams}g (${report.fKcal} kcal · ${report.fPct}%)`,
    proteinGrams: `${report.calc.proteinGrams}g`,
    carbsGrams: `${report.calc.carbGrams}g`,
    fatGrams: `${report.calc.fatGrams}g`,
    proteinSub: `${report.pKcal} kcal (${report.pPct}%)`,
    carbsSub: `${report.cKcal} kcal (${report.cPct}%)`,
    fatSub: `${report.fKcal} kcal (${report.fPct}%)`,
    advice: report.calc.goalCfg.advice,
    eatMore: report.calc.goalCfg.eatMore,
    avoid: report.calc.goalCfg.avoid,
  };

  const handleDownloadPng = async () => {
    setExportingType('png');
    try {
      if (document.fonts && typeof document.fonts.ready !== 'undefined') {
        await document.fonts.ready;
      }
      await exportNutritionPng(exportSummary, onFeedback, exportMode);
    } catch {
      onFeedback('Erro ao gerar PNG', 'Não foi possível gerar a imagem da ficha.');
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExportingType('pdf');
    try {
      if (document.fonts && typeof document.fonts.ready !== 'undefined') {
        await document.fonts.ready;
      }
      await exportNutritionPdf(exportSummary, onFeedback, exportMode);
    } catch {
      onFeedback('Erro ao gerar PDF', 'Não foi possível gerar o PDF visual da ficha.');
    } finally {
      setExportingType(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-slate-900 rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
            <div className="bg-emerald-500/15 text-emerald-400 p-2.5 rounded-2xl shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Simulador IMC & Plano</h2>
              <p className="text-xs text-slate-400">Calcule IMC, calorias, macros, água e baixe a ficha</p>
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Seu Nome (para constar na ficha)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: João Silva"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Peso (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={350}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Altura (cm)</label>
                <input
                  type="number"
                  min={100}
                  max={240}
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Idade (anos)</label>
                <input
                  type="number"
                  min={14}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Sexo Biológico</label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as BiologicalSex)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-white focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  <option value="male">Masculino</option>
                  <option value="female">Feminino</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Nível de Atividade Física</label>
              <select
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {ACTIVITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Objetivo Nutricional</label>
              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value as GoalKey)}
                className="w-full bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-bold text-emerald-300 focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {(Object.keys(GOAL_CONFIG) as GoalKey[]).map((key) => (
                  <option key={key} value={key}>
                    {GOAL_CONFIG[key].badge}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900 rounded-2xl p-4 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Download className="w-4 h-4 text-emerald-400" /> Exportar Ficha Completa:
              </span>
              <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setExportMode('save_and_share')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    exportMode === 'save_and_share'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Share2 className="w-3 h-3" /> Salvar e Compartilhar
                </button>
                <button
                  type="button"
                  onClick={() => setExportMode('save_only')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    exportMode === 'save_only'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Download className="w-3 h-3" /> Só Salvar
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={handleDownloadPng}
                className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold px-3.5 py-2 min-h-[40px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" /> {exportingType === 'png' ? 'Gerando PNG...' : 'Baixar Foto (PNG)'}
              </button>
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={handleDownloadPdf}
                className="bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold px-3.5 py-2 min-h-[40px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" /> {exportingType === 'pdf' ? 'Gerando PDF...' : 'Baixar Documento (PDF)'}
              </button>
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={() => exportNutritionTxt(exportSummary, onFeedback, exportMode)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold px-3 py-2 min-h-[40px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileCode className="w-3.5 h-3.5" /> .TXT
              </button>
            </div>
          </div>

          <div
            className="bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-800 space-y-6 relative overflow-hidden"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 absolute top-0 left-0" />

            <div className="flex flex-wrap items-start justify-between gap-4 pt-1 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="bg-emerald-500 text-slate-950 p-2.5 rounded-2xl shrink-0">
                  <Activity className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-emerald-400 block">
                    Plano Nutricional & IMC · NutriFlow
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                    {report.cleanName}
                  </h3>
                  <p className="text-xs font-medium text-slate-400">
                    Relatório individual de composição e metas
                  </p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-emerald-300 block">{report.calc.goalCfg.badge}</span>
                <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  Emitido em {formatDateBR(getTodayISO())}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/80 p-3.5 rounded-2xl text-center border border-slate-800">
              <div>
                <span className="text-[11px] text-slate-400 font-bold block">Peso</span>
                <span className="text-sm sm:text-base font-extrabold text-white tabular-nums">
                  {report.w.toFixed(1)} kg
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block">Altura</span>
                <span className="text-sm sm:text-base font-extrabold text-white tabular-nums">
                  {report.hCm} cm
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block">Idade</span>
                <span className="text-sm sm:text-base font-extrabold text-white tabular-nums">
                  {report.a} anos
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 font-bold block">Peso Ideal</span>
                <span className="text-xs sm:text-sm font-extrabold text-emerald-400 tabular-nums">
                  {report.minIdeal} - {report.maxIdeal} kg
                </span>
              </div>
            </div>

            <div className="bg-slate-950/70 rounded-2xl p-4 sm:p-5 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-400 block">
                    Índice de Massa Corporal (IMC)
                  </span>
                  <div className="flex items-center gap-2.5 mt-1">
                    <span className="text-3xl font-black text-white tabular-nums">
                      {report.bmi.toFixed(1)}
                    </span>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${report.bmiClass.cls}`}>
                      {report.bmiClass.label}
                    </span>
                  </div>
                </div>
                <div className="text-right hidden sm:block">
                  <span className="text-[11px] text-slate-400 block">Faixa Saudável OMS</span>
                  <span className="text-xs font-bold text-slate-200 tabular-nums">18,5 a 24,9 kg/m²</span>
                </div>
              </div>

              <div className="relative pt-2 pb-1">
                <div className="h-3 w-full rounded-full flex overflow-hidden">
                  <div className="bg-sky-400 h-full" style={{ width: '18.5%' }} />
                  <div className="bg-emerald-500 h-full" style={{ width: '26.5%' }} />
                  <div className="bg-amber-400 h-full" style={{ width: '20%' }} />
                  <div className="bg-orange-500 h-full" style={{ width: '17.5%' }} />
                  <div className="bg-rose-600 h-full" style={{ width: '17.5%' }} />
                </div>
                <div
                  className="absolute top-0.5 -ml-2 transition-all duration-300"
                  style={{ left: `${report.pointerPct}%` }}
                >
                  <div className="w-4 h-6 bg-white border-2 border-slate-950 rounded-md shadow-md" />
                </div>
                <div className="flex justify-between text-[10px] font-semibold text-slate-400 mt-1.5 tabular-nums">
                  <span>&lt;18.5 Abaixo</span>
                  <span>18.5 Normal</span>
                  <span>25 Sobrepeso</span>
                  <span>30+ Obesidade</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-emerald-400">Meta Calórica Diária</span>
                  <Flame className="w-4 h-4 text-orange-400" />
                </div>
                <div className="my-1 tabular-nums">
                  <span className="text-3xl font-black text-white">{report.calc.targetCalories}</span>{' '}
                  <span className="text-xs font-bold text-emerald-400">kcal / dia</span>
                </div>
                <p className="text-[11px] text-slate-300 font-medium tabular-nums">
                  TMB Basal: {report.calc.tmb} kcal · Gasto Total: {report.calc.tdee} kcal
                </p>
              </div>

              <div className="bg-sky-950/40 border border-sky-500/30 rounded-2xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-sky-400">Ingestão de Água</span>
                  <Droplets className="w-4 h-4 text-sky-400" />
                </div>
                <div className="my-1 tabular-nums">
                  <span className="text-3xl font-black text-white">{report.waterL} L</span>{' '}
                  <span className="text-xs font-bold text-sky-400">({report.waterMl} ml)</span>
                </div>
                <p className="text-[11px] text-slate-300 font-medium tabular-nums">
                  Equivale a ~{report.cups} copos de 250 ml ao longo do dia
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-400 mb-3">Distribuição Diária de Macronutrientes</h4>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-rose-950/30 border border-rose-500/25 rounded-2xl p-3.5 text-center tabular-nums">
                  <span className="text-xs font-bold text-rose-400 block">Proteínas</span>
                  <span className="text-xl sm:text-2xl font-black text-white block mt-0.5">
                    {report.calc.proteinGrams}g
                  </span>
                  <span className="text-[11px] font-medium text-rose-300">
                    {report.pKcal} kcal ({report.pPct}%)
                  </span>
                </div>
                <div className="bg-amber-950/30 border border-amber-500/25 rounded-2xl p-3.5 text-center tabular-nums">
                  <span className="text-xs font-bold text-amber-400 block">Carboidratos</span>
                  <span className="text-xl sm:text-2xl font-black text-white block mt-0.5">
                    {report.calc.carbGrams}g
                  </span>
                  <span className="text-[11px] font-medium text-amber-300">
                    {report.cKcal} kcal ({report.cPct}%)
                  </span>
                </div>
                <div className="bg-indigo-950/30 border border-indigo-500/25 rounded-2xl p-3.5 text-center tabular-nums">
                  <span className="text-xs font-bold text-indigo-400 block">Gorduras</span>
                  <span className="text-xl sm:text-2xl font-black text-white block mt-0.5">
                    {report.calc.fatGrams}g
                  </span>
                  <span className="text-[11px] font-medium text-indigo-300">
                    {report.fKcal} kcal ({report.fPct}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 text-slate-100 rounded-2xl p-4 sm:p-5 space-y-3">
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Estratégia & Porções Práticas
              </span>
              <p className="text-xs text-slate-300 leading-relaxed">{report.calc.goalCfg.advice}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="bg-emerald-950/50 border border-emerald-500/25 rounded-xl p-3">
                  <span className="text-[11px] font-bold text-emerald-400 block mb-1">
                    Priorizar no dia a dia:
                  </span>
                  <p className="text-[11px] text-slate-200 leading-relaxed">{report.calc.goalCfg.eatMore}</p>
                </div>
                <div className="bg-rose-950/40 border border-rose-500/25 rounded-xl p-3">
                  <span className="text-[11px] font-bold text-rose-400 block mb-1">Evitar ou reduzir:</span>
                  <p className="text-[11px] text-slate-200 leading-relaxed">{report.calc.goalCfg.avoid}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
