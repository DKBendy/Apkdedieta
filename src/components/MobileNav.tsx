import React from 'react';
import { FileSpreadsheet, LayoutDashboard, TrendingDown, UserCog } from 'lucide-react';
import type { TabKey } from '../types/nutriflow';

interface MobileNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

const MOBILE_ITEMS: { key: TabKey; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Painel', Icon: LayoutDashboard },
  { key: 'bmi', label: 'IMC/Ficha', Icon: FileSpreadsheet },
  { key: 'weight', label: 'Peso', Icon: TrendingDown },
  { key: 'profile', label: 'Perfil', Icon: UserCog },
];

export const MobileNav: React.FC<MobileNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navegação inferior"
      className="md:hidden fixed bottom-0 inset-x-0 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 z-30 px-2 py-1"
    >
      <div className="grid grid-cols-4 gap-1">
        {MOBILE_ITEMS.map(({ key, label, Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              className={`flex flex-col items-center justify-center min-h-[48px] py-1 rounded-xl text-[11px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'text-emerald-400 bg-emerald-500/10'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
