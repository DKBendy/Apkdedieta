import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  onCancel,
  onConfirm,
}) => {
  useBodyScrollLock(open);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 touch-none overscroll-contain">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        className="bg-slate-900 border border-slate-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="bg-rose-500/15 text-rose-400 p-2.5 rounded-2xl shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h3 id="confirm-modal-title" className="text-base font-extrabold text-white">
            {title}
          </h3>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-extrabold bg-rose-500 hover:bg-rose-400 text-white transition"
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
};
