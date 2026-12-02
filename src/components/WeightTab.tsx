import React, { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { Plus, Scale } from 'lucide-react';
import type { WeightLog } from '../types/nutriflow';
import { formatDateBR, getTodayISO } from '../utils/calculations';

interface WeightTabProps {
  weightLogs: WeightLog[];
  onAddWeightLog: (log: WeightLog) => void;
  onDeleteWeightLog: (index: number) => void;
}

export const WeightTab: React.FC<WeightTabProps> = ({
  weightLogs,
  onAddWeightLog,
  onDeleteWeightLog,
}) => {
  const [date, setDate] = useState(getTodayISO());
  const [weight, setWeight] = useState('');
  const [note, setNote] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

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

  const latest = weightLogs[weightLogs.length - 1];
  const first = weightLogs[0];
  let deltaSummary = 'Registre novas pesagens para acompanhar a tendência';
  if (weightLogs.length >= 2 && first && latest) {
    const delta = Math.round((latest.weight - first.weight) * 10) / 10;
    const sign = delta > 0 ? '+' : '';
    deltaSummary = `Variação total no período: ${sign}${delta.toFixed(1)} kg`;
  }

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
