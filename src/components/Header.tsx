import React from 'react';
import { Activity, ChevronLeft, ChevronRight } from 'lucide-react';
import type { TabKey } from '../types/nutriflow';
import { getOffsetDateISO, getTodayISO } from '../utils/calculations';
import { ThemedDatePicker } from './ThemedPickers';

interface HeaderProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  selectedDate: string;
  todayISO?: string;
  onChangeDate: (date: string) => void;
  markedDates?: Set<string>;
}

const NAV_ITEMS: { key: TabKey; label: string }[] = [
  { key: 'dashboard', label: 'Hoje' },
  { key: 'weight', label: 'Evolução' },
  { key: 'profile', label: 'Perfil' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  selectedDate,
  todayISO: todayISOProp,
  onChangeDate,
  markedDates,
}) => {
  const todayISO = todayISOProp || getTodayISO();
  const isToday = selectedDate === todayISO;

  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 min-h-[44px] pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
        >
          <span className="bg-emerald-500 text-white p-1.5 rounded-lg">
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
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] px-1 flex items-center text-sm font-semibold whitespace-nowrap shrink-0 transition-colors border-b-2 ${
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

        <div className="flex items-center gap-1.5 shrink-0">
          {!isToday && (
            <button
              type="button"
              onClick={() => onChangeDate(todayISO)}
              aria-label="Voltar para hoje"
              title="Voltar para hoje"
              className="text-[11px] sm:text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 px-2.5 sm:px-3 min-h-[44px] rounded-xl transition whitespace-nowrap inline-flex items-center"
            >
              <span className="sm:hidden">Voltar hoje</span>
              <span className="hidden sm:inline">Voltar para hoje</span>
            </button>
          )}
          <div className="flex items-center bg-slate-800/90 border border-slate-700 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-label="Dia anterior"
              title="Dia anterior"
              onClick={() => onChangeDate(getOffsetDateISO(selectedDate, -1))}
              className="min-h-[44px] min-w-[44px] text-slate-300 hover:text-white hover:bg-slate-700/70 transition flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <ThemedDatePicker
              compact
              title="Escolher Dia"
              ariaLabel="Data selecionada"
              value={selectedDate}
              todayISO={todayISO}
              onChange={onChangeDate}
              markedDates={markedDates}
            />
            <button
              type="button"
              aria-label="Próximo dia"
              title="Próximo dia"
              onClick={() => onChangeDate(getOffsetDateISO(selectedDate, 1))}
              className="min-h-[44px] min-w-[44px] text-slate-300 hover:text-white hover:bg-slate-700/70 transition flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
