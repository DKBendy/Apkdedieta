import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { CalendarDays, Plus, Scale } from 'lucide-react';
import type { DayData, NutritionTargets, WeightLog } from '../types/nutriflow';
import { formatDateBR, getTodayISO } from '../utils/calculations';

interface WeightTabProps {
  weightLogs: WeightLog[];
  days: Record<string, DayData>;
  targets: NutritionTargets;
  onAddWeightLog: (log: WeightLog) => void;
  onDeleteWeightLog: (index: number) => void;
  onOpenDay: (isoDate: string) => void;
}

type NutrientMetric = 'kcal' | 'prot' | 'carb' | 'fat' | 'water';

const METRIC_META: Record<
  NutrientMetric,
  { label: string; unit: string; color: string; bg: string; badgeCls: string }
> = {
  kcal: {
    label: 'Calorias',
    unit: 'kcal',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.7)',
    badgeCls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  },
  prot: {
    label: 'Proteínas',
    unit: 'g',
    color: '#fb7185',
    bg: 'rgba(251, 113, 133, 0.7)',
    badgeCls: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
  },
  carb: {
    label: 'Carboidratos',
    unit: 'g',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.7)',
    badgeCls: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  },
  fat: {
    label: 'Gorduras',
    unit: 'g',
    color: '#818cf8',
    bg: 'rgba(129, 140, 248, 0.7)',
    badgeCls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/35',
  },
  water: {
    label: 'Água',
    unit: 'ml',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.7)',
    badgeCls: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  },
};

function getRecentDatesISO(numDays: number): string[] {
  const result: string[] = [];
  const today = new Date();
  for (let i = numDays - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const offset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - offset * 60000);
    result.push(local.toISOString().split('T')[0]);
  }
  return result;
}

function formatShortDateBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export const WeightTab: React.FC<WeightTabProps> = ({
  weightLogs,
  days,
  targets,
  onAddWeightLog,
  onDeleteWeightLog,
  onOpenDay,
}) => {
  const [date, setDate] = useState(getTodayISO());
  const [weight, setWeight] = useState('');
  const [note, setNote] = useState('');
  const [selectedMetric, setSelectedMetric] = useState<NutrientMetric>('kcal');
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

  const nutritionCanvasRef = useRef<HTMLCanvasElement>(null);
  const nutritionChartRef = useRef<Chart | null>(null);

  const dailySummaryList = useMemo(() => {
    const recentDates = getRecentDatesISO(periodDays);
    return recentDates.map((iso) => {
      const day = days[iso];
      let kcal = 0;
      let prot = 0;
      let carb = 0;
      let fat = 0;
      const water = Math.round(Number(day?.water) || 0);
      if (day && Array.isArray(day.foods)) {
        for (const f of day.foods) {
          kcal += Number(f.calories) || 0;
          prot += Number(f.protein) || 0;
          carb += Number(f.carbs) || 0;
          fat += Number(f.fat) || 0;
        }
      }
      return {
        date: iso,
        shortLabel: formatShortDateBR(iso),
        kcal: Math.round(kcal),
        prot: Math.round(prot * 10) / 10,
        carb: Math.round(carb * 10) / 10,
        fat: Math.round(fat * 10) / 10,
        water,
        hasEntries: Boolean(day && (day.foods.length > 0 || water > 0)),
      };
    });
  }, [days, periodDays]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels: weightLogs.map((l) => formatDateBR(l.date)),
        datasets: [
          {
            label: 'Peso (kg)',
            data: weightLogs.map((l) => l.weight),
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            tension: 0.3,
            fill: true,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8' },
            grid: { color: 'rgba(148,163,184,0.1)' },
          },
          y: {
            ticks: { color: '#94a3b8' },
            grid: { color: 'rgba(148,163,184,0.1)' },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [weightLogs]);

  useEffect(() => {
    const canvas = nutritionCanvasRef.current;
    if (!canvas) return;

    if (nutritionChartRef.current) {
      nutritionChartRef.current.destroy();
    }

    const meta = METRIC_META[selectedMetric];
    nutritionChartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: dailySummaryList.map((d) => d.shortLabel),
        datasets: [
          {
            label: `${meta.label} (${meta.unit})`,
            data: dailySummaryList.map((d) => d[selectedMetric]),
            backgroundColor: meta.bg,
            borderColor: meta.color,
            borderWidth: 1,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', font: { size: 11 } },
            grid: { color: 'rgba(148,163,184,0.08)' },
          },
          y: {
            beginAtZero: true,
            ticks: { color: '#94a3b8', font: { size: 11 } },
            grid: { color: 'rgba(148,163,184,0.1)' },
          },
        },
      },
    });

    return () => {
      if (nutritionChartRef.current) {
        nutritionChartRef.current.destroy();
        nutritionChartRef.current = null;
      }
    };
  }, [dailySummaryList, selectedMetric]);

  const latest = weightLogs[weightLogs.length - 1];
  const first = weightLogs[0];
  let deltaSummary = 'Registre novas pesagens para acompanhar a tendência';
  if (weightLogs.length >= 2 && first && latest) {
    const delta = Math.round((latest.weight - first.weight) * 10) / 10;
    const sign = delta > 0 ? '+' : '';
    deltaSummary = `Variação total no período: ${sign}${delta.toFixed(1)} kg`;
  }

  const metricTarget =
    selectedMetric === 'kcal'
      ? `${targets.targetCalories} kcal`
      : selectedMetric === 'prot'
        ? `${targets.proteinGrams}g`
        : selectedMetric === 'carb'
          ? `${targets.carbGrams}g`
          : selectedMetric === 'fat'
            ? `${targets.fatGrams}g`
            : `${targets.waterTarget} ml`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericWeight = Number(weight);
    if (!numericWeight || numericWeight <= 0) return;

    onAddWeightLog({
      date: date || getTodayISO(),
      weight: numericWeight,
      note: note.trim(),
    });
    setWeight('');
    setNote('');
  };

  return (
    <section className="space-y-6">
      {/* Consumo diário de calorias e macros ao longo dos dias */}
      <div className="bg-slate-900 rounded-3xl p-6 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-emerald-400" />
              <span>Consumo ao Longo dos Dias</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              Meta diária de {METRIC_META[selectedMetric].label.toLowerCase()}: {metricTarget}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {([7, 14, 30] as const).map((daysCount) => (
              <button
                key={daysCount}
                type="button"
                onClick={() => setPeriodDays(daysCount)}
                className={`text-xs font-bold px-2.5 py-1.5 min-h-[34px] rounded-lg border transition tabular-nums ${
                  periodDays === daysCount
                    ? 'bg-slate-800 text-white border-slate-600'
                    : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {daysCount}d
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(Object.keys(METRIC_META) as NutrientMetric[]).map((key) => {
            const m = METRIC_META[key];
            const active = selectedMetric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedMetric(key)}
                className={`text-xs font-bold py-2 px-2.5 min-h-[40px] rounded-xl border transition ${
                  active
                    ? m.badgeCls
                    : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {m.label} ({m.unit})
              </button>
            );
          })}
        </div>

        <div className="h-56 w-full">
          <canvas ref={nutritionCanvasRef} />
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Resumo Diário ({periodDays} dias)
            </h3>
            <span className="text-[11px] text-slate-400">
              Toque em um dia para abrir no Painel Diário
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 max-h-60 overflow-y-auto pr-1">
            {dailySummaryList
              .slice()
              .reverse()
              .map((day) => (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onOpenDay(day.date)}
                  className={`rounded-xl p-2.5 border text-left transition hover:border-emerald-500/50 hover:bg-slate-900 active:scale-[0.98] ${
                    day.hasEntries
                      ? 'bg-slate-950/90 border-slate-700/80'
                      : 'bg-slate-950/35 border-slate-800/50 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-slate-300 tabular-nums">
                      {day.shortLabel}
                    </span>
                    <span
                      className={`text-[11px] font-extrabold tabular-nums ${
                        day.kcal > 0 ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {day.kcal} kcal
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 tabular-nums leading-tight">
                    P:{day.prot}g · C:{day.carb}g · G:{day.fat}g
                  </p>
                  <p className="text-[10px] text-sky-400/90 mt-0.5 tabular-nums leading-tight">
                    Água: {day.water} ml
                  </p>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Registro e evolução de peso */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-slate-900 rounded-3xl p-6 border border-slate-800">
          <h2 className="text-base font-bold text-white mb-1 flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <span>Registrar Peso</span>
          </h2>
          <p className="text-xs text-slate-400 mb-5">
            Acompanhe sua evolução e atualize suas metas automaticamente.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Data da Pesagem</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Peso Atual (kg)</label>
              <input
                type="number"
                step="0.1"
                min={25}
                max={350}
                required
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="Ex: 74.5"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Observação (opcional)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Em jejum pela manhã"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" /> Salvar Peso
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="bg-slate-900 rounded-3xl p-6 border border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-white">Gráfico de Peso (kg)</h3>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">{deltaSummary}</p>
              </div>
              <span className="text-xs font-bold text-emerald-300 tabular-nums">
                {latest ? `Atual: ${latest.weight.toFixed(1)} kg` : 'Atual: -- kg'}
              </span>
            </div>
            <div className="h-64 w-full">
              <canvas ref={canvasRef} />
            </div>
          </div>

          <div className="bg-slate-900 rounded-3xl p-6 border border-slate-800">
            <h3 className="text-base font-bold text-white mb-4">Histórico de Pesagens</h3>
            <div className="divide-y divide-slate-800">
              {weightLogs
                .slice()
                .reverse()
                .map((item, revIdx) => {
                  const realIdx = weightLogs.length - 1 - revIdx;
                  return (
                    <div key={`${item.date}-${realIdx}`} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-white tabular-nums">
                          {Number(item.weight).toFixed(1)} kg{' '}
                          <span className="text-xs font-normal text-slate-400 ml-2">
                            {formatDateBR(item.date)}
                          </span>
                        </p>
                        {item.note && <p className="text-xs text-slate-400 mt-0.5">{item.note}</p>}
                      </div>
                      {weightLogs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteWeightLog(realIdx)}
                          className="text-xs text-slate-400 hover:text-rose-400 transition min-h-[36px] px-2"
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
