import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  LayoutDashboard,
  TrendingDown,
  UserCog,
} from 'lucide-react';
import type { TabKey } from '../types/nutriflow';

interface MobileNavProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const MOBILE_ITEMS: {
  key: TabKey;
  label: string;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'dashboard', label: 'Painel Diário', subtitle: 'Calorias & Água', Icon: LayoutDashboard },
  { key: 'bmi', label: 'IMC & Ficha', subtitle: 'Relatório & PDF', Icon: FileSpreadsheet },
  { key: 'weight', label: 'Evolução', subtitle: 'Peso & Consumo', Icon: TrendingDown },
  { key: 'profile', label: 'Perfil', subtitle: 'Metas & Dados', Icon: UserCog },
];

export const MobileNav: React.FC<MobileNavProps> = ({
  activeTab,
  onSelectTab,
  isOpen: controlledOpen,
  onOpenChange,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };

  const activeItem = MOBILE_ITEMS.find((item) => item.key === activeTab) || MOBILE_ITEMS[0];
  const ActiveIcon = activeItem.Icon;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelect = (tab: TabKey) => {
    onSelectTab(tab);
    setIsOpen(false);
  };

  return (
    <div className="md:hidden">
      {/* Puxador compacto e discreto na lateral esquerda */}
      <button
        type="button"
        aria-label="Abrir navegação"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const endX = e.changedTouches[0]?.clientX ?? null;
          if (touchStartXRef.current !== null && endX !== null && endX - touchStartXRef.current > 20) {
            setIsOpen(true);
          }
          touchStartXRef.current = null;
        }}
        className={`fixed left-0 top-1/2 -translate-y-1/2 z-40 flex flex-col items-center justify-center gap-1 w-7 py-2.5 rounded-r-xl border border-l-0 border-slate-700/75 bg-slate-900/85 backdrop-blur-md text-slate-300 shadow-lg transition-all duration-200 active:scale-95 ${
          isOpen ? '-translate-x-full opacity-0 pointer-events-none' : 'translate-x-0 opacity-100'
        }`}
      >
        <ActiveIcon className="w-3.5 h-3.5 text-slate-200" />
        <ChevronRight className="w-3.5 h-3.5 text-emerald-400" />
      </button>

      {/* Fundo escuro ao abrir o menu lateral */}
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] z-40 transition-opacity"
        />
      )}

      {/* Gaveta retrátil de abas no lado esquerdo */}
      <nav
        aria-label="Navegação lateral retrátil"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const endX = e.changedTouches[0]?.clientX ?? null;
          if (touchStartXRef.current !== null && endX !== null && touchStartXRef.current - endX > 36) {
            setIsOpen(false);
          }
          touchStartXRef.current = null;
        }}
        className={`fixed left-0 top-1/2 -translate-y-1/2 z-50 w-56 max-w-[78vw] bg-slate-900/98 backdrop-blur-xl border border-l-0 border-slate-700/80 rounded-r-2xl shadow-2xl p-2.5 transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Menu
          </span>
          <button
            type="button"
            aria-label="Recolher menu"
            onClick={() => setIsOpen(false)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg min-h-[34px] transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Recolher</span>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          {MOBILE_ITEMS.map(({ key, label, subtitle, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelect(key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 min-h-[46px] rounded-xl text-left transition-colors border ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                    : 'bg-slate-950/40 text-slate-200 border-slate-800/80 hover:bg-slate-800/80'
                }`}
              >
                <span
                  className={`p-1.5 rounded-lg shrink-0 ${
                    active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight truncate">{label}</span>
                  <span className="block text-[11px] text-slate-400 leading-tight mt-0.5 truncate">
                    {subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
