import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  isQuotaExceededError,
  isSpecificDailyReadQuotaError,
} from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error ?? 'Erro inesperado'),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('NutriFlow ErrorBoundary caught error:', error, info);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const quotaHit = isQuotaExceededError(this.state.errorMessage);
    const readQuotaHit = isSpecificDailyReadQuotaError(this.state.errorMessage);
    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-white">
            {quotaHit ? 'Limite diário do banco atingido' : 'Algo inesperado aconteceu na tela'}
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            {quotaHit
              ? 'A cota gratuita diária do Firestore foi excedida. Ela é redefinida automaticamente no dia seguinte, ou você pode ajustar o plano no Firebase Console.'
              : 'Seus registros locais continuam salvos com segurança neste dispositivo. Você pode tentar continuar ou recarregar o aplicativo.'}
          </p>
          {readQuotaHit && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-bold text-sky-400 underline break-all"
            >
              Abrir configuração do Firestore no Console Firebase
            </a>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-xs px-4 py-3 min-h-[44px] rounded-xl transition"
            >
              <span>Tentar continuar</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-3 min-h-[44px] rounded-xl transition"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar Aplicativo</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
