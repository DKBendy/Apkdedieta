import React from 'react';
import {
  BookOpen,
  FileSpreadsheet,
  LayoutDashboard,
  TrendingDown,
  UserCog,
} from 'lucide-react';
import type { TabKey } from '../types/nutriflow';

interface MobileNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

const MOBILE_ITEMS: {
  key: TabKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'dashboard', label: 'Hoje', Icon: LayoutDashboard },
  { key: 'weight', label: 'Evolução', Icon: TrendingDown },
  { key: 'guides', label: 'Guias', Icon: BookOpen },
  { key: 'bmi', label: 'IMC', Icon: FileSpreadsheet },
  { key: 'profile', label: 'Perfil', Icon: UserCog },
];

export const MobileNav: React.FC<MobileNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Navegação inferior"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800/90 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-[62px]">
        {MOBILE_ITEMS.map(({ key, label, Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectTab(key)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${
                active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-emerald-400"
                />
              )}
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
