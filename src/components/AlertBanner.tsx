import React from 'react';
import { AlertTriangle, CheckCircle2, Cloud, Download, Droplets, Info, Undo2 } from 'lucide-react';
import type { AlertBannerState } from '../types/nutriflow';

interface AlertBannerProps {
  alert: AlertBannerState;
  onQuickAddWater: (ml: number) => void;
  onUndo?: () => void;
  onDismiss: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  alert,
  onQuickAddWater,
  onUndo,
  onDismiss,
}) => {
  const mode = alert.mode;
  const isWater = mode === 'water';

  const modeStyles: Record<
    AlertBannerState['mode'],
    { border: string; iconWrap: string; icon: React.ReactNode }
  > = {
    water: {
      border: 'border-sky-500/45',
      iconWrap: 'bg-sky-500/15 text-sky-400',
      icon: <Droplets className="w-5 h-5" />,
    },
    sync: {
      border: 'border-emerald-500/45',
      iconWrap: 'bg-emerald-500/15 text-emerald-400',
      icon: <Cloud className="w-5 h-5" />,
    },
    success: {
      border: 'border-emerald-500/45',
      iconWrap: 'bg-emerald-500/15 text-emerald-400',
      icon: <CheckCircle2 className="w-5 h-5" />,
    },
    download: {
      border: 'border-sky-500/45',
      iconWrap: 'bg-sky-500/15 text-sky-400',
      icon: <Download className="w-5 h-5" />,
    },
    error: {
      border: 'border-rose-500/45',
      iconWrap: 'bg-rose-500/15 text-rose-400',
      icon: <AlertTriangle className="w-5 h-5" />,
    },
    info: {
      border: 'border-indigo-500/40',
      iconWrap: 'bg-indigo-500/15 text-indigo-400',
      icon: <Info className="w-5 h-5" />,
    },
  };

  const activeStyle = modeStyles[mode] || modeStyles.info;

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
        className={`bg-slate-900 shadow-2xl rounded-2xl p-4 flex items-start gap-3 border ${activeStyle.border}`}
      >
        <div className={`p-2.5 rounded-xl shrink-0 ${activeStyle.iconWrap}`}>
          {activeStyle.icon}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-bold text-slate-100 text-sm">{alert.title}</h4>
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{alert.message}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {isWater && (
              <button
                type="button"
                onClick={() => onQuickAddWater(200)}
                className="text-xs bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold px-3 py-1.5 min-h-[36px] rounded-lg transition whitespace-nowrap"
              >
                +200ml agora
              </button>
            )}
            {alert.undoLabel && onUndo && (
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-1.5 text-xs bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-bold px-3 py-1.5 min-h-[36px] rounded-lg transition whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span>{alert.undoLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium px-3 py-1.5 min-h-[36px] rounded-lg transition whitespace-nowrap"
            >
              Dispensar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
