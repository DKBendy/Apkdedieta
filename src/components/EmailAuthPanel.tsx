import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  UserPlus,
} from 'lucide-react';

interface EmailAuthPanelProps {
  busy: boolean;
  pendingVerificationEmail: string | null;
  defaultName?: string;
  onEmailSignIn: (email: string, password: string) => void | Promise<void>;
  onEmailSignUp: (email: string, password: string, displayName?: string) => void | Promise<void>;
  onCheckEmailVerified: () => void | Promise<void>;
  onResendVerification: () => void | Promise<void>;
  onSendPasswordReset: (email: string) => void | Promise<void>;
  onSignOutPending: () => void | Promise<void>;
}

export const EmailAuthPanel: React.FC<EmailAuthPanelProps> = ({
  busy,
  pendingVerificationEmail,
  defaultName = '',
  onEmailSignIn,
  onEmailSignUp,
  onCheckEmailVerified,
  onResendVerification,
  onSendPasswordReset,
  onSignOutPending,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState(defaultName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  if (pendingVerificationEmail !== null) {
    return (
      <div className="bg-amber-950/35 border border-amber-500/35 rounded-2xl p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-amber-500/15 text-amber-300 shrink-0">
            <Mail className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-amber-200">
              Confirme seu e-mail para ativar a nuvem
            </p>
            <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
              Enviamos um link de confirmação para{' '}
              <strong className="text-white break-all">{pendingVerificationEmail || 'seu e-mail'}</strong>.
              Abra o link (confira também o Spam) e toque no botão abaixo.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCheckEmailVerified}
            className="w-full inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{busy ? 'Verificando...' : 'Já confirmei meu e-mail'}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onResendVerification}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 font-bold text-xs px-3 py-2 min-h-[38px] rounded-xl transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reenviar link</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onSignOutPending}
              className="inline-flex items-center justify-center gap-1.5 bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-slate-300 border border-slate-800 font-semibold text-xs px-3 py-2 min-h-[38px] rounded-xl transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Trocar conta</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'register') {
      void onEmailSignUp(email, password, displayName);
    } else {
      void onEmailSignIn(email, password);
    }
  };

  return (
    <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setMode('login')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 min-h-[38px] rounded-lg text-xs font-extrabold transition ${
            mode === 'login'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>Já tenho conta</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`inline-flex items-center justify-center gap-1.5 py-2 min-h-[38px] rounded-lg text-xs font-extrabold transition ${
            mode === 'register'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Criar conta</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'register' && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Seu nome (opcional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex: Maria Silva"
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 min-h-[42px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">E-mail</label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seuemail@exemplo.com"
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 min-h-[42px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              Senha {mode === 'register' ? '(mínimo 6 caracteres)' : ''}
            </label>
            {mode === 'login' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onSendPasswordReset(email)}
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 transition"
              >
                <KeyRound className="w-3 h-3" /> Esqueci minha senha
              </button>
            )}
          </div>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-3 pr-10 py-2 min-h-[42px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200 transition"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-4 py-3 min-h-[44px] rounded-xl transition"
        >
          {mode === 'register' ? (
            <>
              <UserPlus className="w-4 h-4" />
              <span>{busy ? 'Criando conta...' : 'Criar conta e salvar na nuvem'}</span>
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              <span>{busy ? 'Entrando...' : 'Entrar com E-mail e Senha'}</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
};
