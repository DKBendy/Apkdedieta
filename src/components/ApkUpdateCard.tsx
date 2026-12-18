import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import type { FeedbackCallback } from '../types/nutriflow';
import {
  APK_LATEST_DOWNLOAD_URL,
  checkLatestApkRelease,
  downloadAndLaunchAndroidInstaller,
  getInstalledAppVersionInfo,
  getWebBuildVersionInfo,
  isRemoteReleaseNewer,
  type LocalAppVersionInfo,
  type RemoteApkReleaseInfo,
} from '../utils/appUpdate';

interface ApkUpdateCardProps {
  variant?: 'compact' | 'full';
  onFeedback?: FeedbackCallback;
}

type UpdateCheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'up_to_date'; remote: RemoteApkReleaseInfo }
  | { status: 'update_available'; remote: RemoteApkReleaseInfo; versionUnknown?: boolean }
  | { status: 'downloading'; remote?: RemoteApkReleaseInfo }
  | { status: 'permission_required'; message: string; remote?: RemoteApkReleaseInfo }
  | { status: 'installer_opened'; message: string; remote?: RemoteApkReleaseInfo }
  | { status: 'error'; message: string };

export const ApkUpdateCard: React.FC<ApkUpdateCardProps> = ({
  variant = 'full',
  onFeedback,
}) => {
  const [localInfo, setLocalInfo] = useState<LocalAppVersionInfo>(() =>
    getWebBuildVersionInfo(),
  );
  const [publishedVersion, setPublishedVersion] = useState<string | null>(null);
  const [checkState, setCheckState] = useState<UpdateCheckState>({ status: 'idle' });

  useEffect(() => {
    let active = true;
    void getInstalledAppVersionInfo().then((info) => {
      if (active) setLocalInfo(info);
    });
    if (!getWebBuildVersionInfo().isNative) {
      void checkLatestApkRelease(false).then((res) => {
        if (active && res.ok && res.release.version) {
          setPublishedVersion(res.release.version);
        }
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const handleCheckNativeUpdate = async () => {
    setCheckState({ status: 'checking' });
    const res = await checkLatestApkRelease(true);
    if (!res.ok) {
      setCheckState({ status: 'error', message: res.errorMessage });
      onFeedback?.('Verificação de Atualização', res.errorMessage, 'error');
      return;
    }

    const newer = isRemoteReleaseNewer(res.release, localInfo);
    if (newer === false) {
      setCheckState({ status: 'up_to_date', remote: res.release });
      onFeedback?.(
        'NutriFlow Atualizado',
        `Você já está na versão mais recente (v${localInfo.version}).`,
        'success',
      );
      return;
    }

    setCheckState({
      status: 'update_available',
      remote: res.release,
      versionUnknown: newer === null,
    });
  };

  const handleDownloadAndInstallNative = async (useCachedIfRecent = false) => {
    const activeRemote =
      'remote' in checkState && checkState.remote ? checkState.remote : undefined;
    setCheckState({ status: 'downloading', remote: activeRemote });
    try {
      const outcome = await downloadAndLaunchAndroidInstaller(
        APK_LATEST_DOWNLOAD_URL,
        useCachedIfRecent,
      );
      if (outcome.status === 'permission_required') {
        setCheckState({
          status: 'permission_required',
          message: outcome.message,
          remote: activeRemote,
        });
        onFeedback?.('Permissão Necessária', outcome.message, 'info');
      } else {
        setCheckState({
          status: 'installer_opened',
          message: outcome.message,
          remote: activeRemote,
        });
        onFeedback?.('Instalador Aberto', outcome.message, 'download');
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível baixar a atualização dentro do app.';
      setCheckState({
        status: 'error',
        message: `${msg} Use o botão de download direto abaixo.`,
      });
      onFeedback?.('Erro ao Atualizar', msg, 'error');
    }
  };

  const handleWebDownloadClick = () => {
    onFeedback?.(
      'Download do APK Iniciado',
      'Baixando a versão mais recente (NutriFlow-Android.apk). Após concluir, toque no arquivo para instalar ou atualizar.',
      'download',
    );
  };

  const versionText = localInfo.isNative
    ? `Versão instalada: v${localInfo.version}`
    : publishedVersion && publishedVersion !== localInfo.version
      ? `Versão atual: v${publishedVersion} (build v${localInfo.version})`
      : `Versão atual: v${localInfo.version}`;

  const isCompact = variant === 'compact';

  return (
    <div
      className={`bg-slate-900 border border-emerald-500/30 rounded-3xl ${
        isCompact ? 'p-4' : 'p-6'
      } space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-emerald-500/15 text-emerald-400 p-2.5 rounded-2xl shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-white leading-tight">
              {localInfo.isNative
                ? 'Atualização do Aplicativo Android'
                : 'Instalar ou Atualizar Aplicativo (APK)'}
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
              {versionText}
            </p>
          </div>
        </div>

        {!localInfo.isNative ? (
          <a
            href={APK_LATEST_DOWNLOAD_URL}
            download="NutriFlow-Android.apk"
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleWebDownloadClick}
            className={`${
              isCompact ? 'w-full sm:w-auto' : 'w-full sm:w-auto'
            } inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] text-white font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition whitespace-nowrap`}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Instalar / Atualizar aplicativo</span>
          </a>
        ) : checkState.status === 'update_available' ? (
          <button
            type="button"
            onClick={() => handleDownloadAndInstallNative(false)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>
              {checkState.remote.version
                ? `Atualizar para v${checkState.remote.version}`
                : 'Baixar e Atualizar APK'}
            </span>
          </button>
        ) : checkState.status === 'permission_required' ? (
          <button
            type="button"
            onClick={() => handleDownloadAndInstallNative(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Abrir instalador do Android</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={checkState.status === 'checking' || checkState.status === 'downloading'}
            onClick={handleCheckNativeUpdate}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-xs px-4 py-2.5 min-h-[42px] rounded-xl transition whitespace-nowrap"
          >
            <RefreshCw
              className={`w-4 h-4 shrink-0 ${
                checkState.status === 'checking' || checkState.status === 'downloading'
                  ? 'animate-spin'
                  : ''
              }`}
            />
            <span>
              {checkState.status === 'checking'
                ? 'Verificando...'
                : checkState.status === 'downloading'
                  ? 'Baixando APK...'
                  : 'Verificar atualização'}
            </span>
          </button>
        )}
      </div>

      {!localInfo.isNative && (
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Baixa sempre o instalador Android mais recente (<strong className="text-slate-200">NutriFlow-Android.apk</strong>) sem precisar abrir o GitHub. Ao concluir o download, toque no arquivo e confirme a instalação ou atualização no Android.
        </p>
      )}

      {localInfo.isNative && checkState.status === 'up_to_date' && (
        <div className="bg-emerald-950/50 border border-emerald-500/35 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Você já está na versão mais recente (v{localInfo.version}).</span>
          </div>
          <a
            href={APK_LATEST_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold text-sky-300 hover:underline inline-flex items-center gap-1"
          >
            <ExternalLink className="w-3 h-3" /> Link direto do APK
          </a>
        </div>
      )}

      {localInfo.isNative && checkState.status === 'update_available' && (
        <div className="bg-sky-950/45 border border-sky-500/35 rounded-2xl p-3 space-y-1.5">
          <p className="text-xs font-bold text-sky-200">
            {checkState.versionUnknown
              ? 'Nova compilação publicada encontrada.'
              : `Nova versão disponível: v${checkState.remote.version} (instalada: v${localInfo.version})`}
          </p>
          <p className="text-[11px] text-slate-300 leading-snug">
            Ao tocar no botão acima, o APK mais recente será baixado e o instalador do Android será aberto para você confirmar a atualização. Seus dados locais não serão apagados.
          </p>
        </div>
      )}

      {localInfo.isNative &&
        (checkState.status === 'permission_required' ||
          checkState.status === 'installer_opened') && (
          <div className="bg-amber-950/45 border border-amber-500/35 rounded-2xl p-3 space-y-1.5">
            <p className="text-xs font-semibold text-amber-200">{checkState.message}</p>
            <a
              href={APK_LATEST_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-sky-300 hover:underline inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" /> Baixar APK pelo navegador (alternativa)
            </a>
          </div>
        )}

      {localInfo.isNative && checkState.status === 'error' && (
        <div className="bg-rose-950/50 border border-rose-500/35 rounded-2xl p-3 space-y-2">
          <div className="flex items-start gap-2 text-xs text-rose-200 leading-snug">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{checkState.message}</span>
          </div>
          <a
            href={APK_LATEST_DOWNLOAD_URL}
            download="NutriFlow-Android.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 font-bold text-xs px-3.5 py-2 rounded-xl transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar APK pelo link direto</span>
          </a>
        </div>
      )}
    </div>
  );
};
