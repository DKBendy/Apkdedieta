import React from 'react';
import { Activity } from 'lucide-react';
import type { TabKey } from '../types/nutriflow';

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
  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
        >
          <span className="bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 p-1.5 rounded-lg">
            <Activity className="w-4 h-4" />
          </span>
          <span className="font-extrabold text-lg tracking-tight text-white">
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

        <div className="flex items-center gap-2 shrink-0">
          <input
            type="date"
            aria-label="Data selecionada"
            value={selectedDate}
            onChange={(e) => onChangeDate(e.target.value)}
            className="text-xs font-medium bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 min-h-[40px] text-slate-200 focus:ring-2 focus:ring-emerald-500 outline-none cursor-pointer tabular-nums"
          />
        </div>
      </div>
    </header>
  );
};
