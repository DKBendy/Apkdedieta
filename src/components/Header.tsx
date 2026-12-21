import React from 'react';
import { Activity, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { TabKey } from '../types/nutriflow';
import { formatDateBR, getOffsetDateISO, getTodayISO } from '../utils/calculations';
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
      <div className="max-w-6xl mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6 min-w-0">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 min-h-[44px] pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
        >
          <span className="bg-emerald-500 text-white p-1.5 rounded-lg shrink-0">
            <Activity className="w-4 h-4" />
          </span>
          <span className="font-extrabold text-[15px] sm:text-lg tracking-tight text-white">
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

        <div className="flex items-center gap-1.5 shrink-0 min-w-0">
          {!isToday && (
            <button
              type="button"
              onClick={() => onChangeDate(todayISO)}
              aria-label="Voltar para hoje"
              title="Voltar para hoje"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 px-3 min-h-[44px] rounded-xl transition whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar para hoje</span>
            </button>
          )}
          <div className="flex items-center bg-slate-800/90 border border-slate-700 rounded-xl overflow-hidden shrink-0">
            <button
              type="button"
              aria-label="Dia anterior"
              title="Dia anterior"
              onClick={() => onChangeDate(getOffsetDateISO(selectedDate, -1))}
              className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] text-slate-300 hover:text-white hover:bg-slate-700/70 transition flex items-center justify-center shrink-0"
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
              className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] text-slate-300 hover:text-white hover:bg-slate-700/70 transition flex items-center justify-center shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {!isToday && (
        <div className="sm:hidden border-t border-slate-800/70 bg-slate-900/95 px-2.5 py-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-400 truncate tabular-nums">
            Exibindo {formatDateBR(selectedDate)}
          </span>
          <button
            type="button"
            onClick={() => onChangeDate(todayISO)}
            aria-label="Voltar para hoje"
            className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/40 px-3 min-h-[40px] rounded-xl transition whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Voltar para hoje</span>
          </button>
        </div>
      )}
    </header>
  );
};
