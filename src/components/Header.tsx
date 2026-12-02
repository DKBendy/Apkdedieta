import React from 'react';
import { Activity, ChevronLeft, ChevronRight } from 'lucide-react';
import type { TabKey } from '../types/nutriflow';
import { getOffsetDateISO, getTodayISO } from '../utils/calculations';

interface HeaderProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  selectedDate: string;
  onChangeDate: (date: string) => void;
}

const NAV_ITEMS: { key: TabKey; label: string }[] = [
  { key: 'dashboard', label: 'Painel Diário' },
  { key: 'bmi', label: 'IMC & Ficha' },
  { key: 'weight', label: 'Evolução' },
  { key: 'profile', label: 'Perfil' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  selectedDate,
  onChangeDate,
}) => {
  const todayISO = getTodayISO();
  const isToday = selectedDate === todayISO;

  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-6">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
        >
          <span className="bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 p-1.5 rounded-lg">
            <Activity className="w-4 h-4" />
          </span>
          <span className="font-extrabold text-base sm:text-lg tracking-tight text-white">
            Nutri<span className="text-emerald-400">Flow</span>
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-6" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={`py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  active
                    ? 'text-emerald-400 border-emerald-400'
                    : 'text-slate-400 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!isToday && (
            <button
              type="button"
              onClick={() => onChangeDate(todayISO)}
              className="text-[11px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 px-2 py-1.5 min-h-[36px] rounded-xl transition whitespace-nowrap"
            >
              Hoje
            </button>
          )}
          <div className="flex items-center bg-slate-800/90 border border-slate-700 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-label="Dia anterior"
              title="Dia anterior"
              onClick={() => onChangeDate(getOffsetDateISO(selectedDate, -1))}
              className="px-1.5 sm:px-2 min-h-[38px] text-slate-300 hover:text-white hover:bg-slate-700/70 transition flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              aria-label="Data selecionada"
              value={selectedDate}
              onChange={(e) => onChangeDate(e.target.value)}
              className="text-[11px] sm:text-xs font-medium bg-transparent px-1 sm:px-1.5 min-h-[38px] text-slate-200 focus:outline-none cursor-pointer tabular-nums w-[108px] sm:w-auto"
            />
            <button
              type="button"
              aria-label="Próximo dia"
              title="Próximo dia"
              onClick={() => onChangeDate(getOffsetDateISO(selectedDate, 1))}
              className="px-1.5 sm:px-2 min-h-[38px] text-slate-300 hover:text-white hover:bg-slate-700/70 transition flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
