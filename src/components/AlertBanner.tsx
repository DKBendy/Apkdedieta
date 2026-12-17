import React from 'react';
import { Cloud, Droplets, Info } from 'lucide-react';
import type { AlertBannerState } from '../types/nutriflow';

interface AlertBannerProps {
  alert: AlertBannerState;
  onQuickAddWater: (ml: number) => void;
  onDismiss: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  alert,
  onQuickAddWater,
  onDismiss,
}) => {
  const isSync = alert.mode === 'sync';
  const isWater = alert.mode === 'water';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-4 right-4 left-4 md:left-auto md:w-96 z-50 transition-all duration-200 ${
        alert.visible
          ? 'translate-y-0 opacity-100 pointer-events-auto'
          : '-translate-y-48 opacity-0 pointer-events-none'
      }`}
    >
      <div
        className={`bg-slate-900 shadow-2xl rounded-2xl p-4 flex items-start gap-3 border ${
          isSync ? 'border-emerald-500/45' : 'border-sky-500/40'
        }`}
      >
        <div
          className={`p-2.5 rounded-xl shrink-0 ${
            isSync ? 'bg-emerald-500/15 text-emerald-400' : 'bg-sky-500/15 text-sky-400'
          }`}
        >
          {isWater ? (
            <Droplets className="w-5 h-5" />
          ) : isSync ? (
            <Cloud className="w-5 h-5" />
          ) : (
            <Info className="w-5 h-5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-bold text-slate-100 text-sm">{alert.title}</h4>
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{alert.message}</p>
          <div className="mt-2.5 flex gap-2">
            {isWater && (
              <button
                type="button"
                onClick={() => onQuickAddWater(200)}
                className="text-xs bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg transition whitespace-nowrap"
              >
                +200ml agora
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium px-3 py-1.5 rounded-lg transition whitespace-nowrap"
            >
              Dispensar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
