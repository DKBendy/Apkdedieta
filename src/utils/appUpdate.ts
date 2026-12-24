import { App as CapApp } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { isRunningInCapacitorNative } from './notifications';

export const APK_LATEST_DOWNLOAD_URL =
  'https://github.com/DKBendy/Apkdedieta/releases/latest/download/NutriFlow-Android.apk';

export const GITHUB_LATEST_RELEASE_API_URL =
  'https://api.github.com/repos/DKBendy/Apkdedieta/releases/latest';

export interface LocalAppVersionInfo {
  version: string;
  build: string;
  isNative: boolean;
}

export interface RemoteApkReleaseInfo {
  version: string | null;
  buildCode: number | null;
  tagName: string;
  title: string;
  publishedAt: string | null;
  downloadUrl: string;
}

export type CheckApkReleaseResult =
  | { ok: true; release: RemoteApkReleaseInfo }
  | { ok: false; errorMessage: string };

interface AppUpdateNativePlugin {
  downloadAndInstallApk: (options: {
    url: string;
    useCachedIfRecent?: boolean;
  }) => Promise<{ status: 'installer_opened' | 'permission_required'; message?: string }>;
}

const AppUpdateNative = registerPlugin<AppUpdateNativePlugin>('AppUpdate');

export function getWebBuildVersionInfo(): LocalAppVersionInfo {
  const version =
    typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
      ? __APP_VERSION__.trim().replace(/^v/i, '')
      : '1.0.22';
  const build =
    typeof __APP_BUILD__ === 'string' && __APP_BUILD__.trim()
      ? __APP_BUILD__.trim()
      : '122';
  return {
    version,
    build,
    isNative: isRunningInCapacitorNative(),
  };
}

export async function getInstalledAppVersionInfo(): Promise<LocalAppVersionInfo> {
  const fallback = getWebBuildVersionInfo();
  if (!isRunningInCapacitorNative()) {
    return fallback;
  }
  try {
    const info = await CapApp.getInfo();
    return {
      version: (info.version || fallback.version).replace(/^v/i, ''),
      build: info.build || fallback.build,
      isNative: true,
    };
  } catch {
    return fallback;
  }
}

export function compareVersions(remoteRaw: string, localRaw: string): number {
  const parse = (val: string) =>
    val
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const digits = /^\d+/.exec(part);
        return digits ? Number(digits[0]) : 0;
      });

  const a = parse(remoteRaw);
  const b = parse(localRaw);
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av > bv) return 1;
    if (av < bv) return -1;
  }
  return 0;
}

export function isRemoteReleaseNewer(
  remote: RemoteApkReleaseInfo,
  local: LocalAppVersionInfo,
): boolean | null {
  if (remote.version) {
    const cmp = compareVersions(remote.version, local.version);
    if (cmp !== 0) return cmp > 0;
  }
  const localBuildNum = Number(local.build);
  if (
    remote.buildCode !== null &&
    Number.isFinite(localBuildNum) &&
    localBuildNum > 0
  ) {
    return remote.buildCode > localBuildNum;
  }
  if (remote.version) return false;
  return null;
}

let cachedRelease: { at: number; data: RemoteApkReleaseInfo } | null = null;

export async function checkLatestApkRelease(
  forceFresh = true,
): Promise<CheckApkReleaseResult> {
  if (!forceFresh && cachedRelease && Date.now() - cachedRelease.at < 5 * 60 * 1000) {
    return { ok: true, release: cachedRelease.data };
  }

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 9000);
    const response = await fetch(GITHUB_LATEST_RELEASE_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (!response.ok) {
      return {
        ok: false,
        errorMessage:
          response.status === 404
            ? 'Nenhuma release publicada encontrada ainda. Você ainda pode usar o download direto.'
            : `Não foi possível consultar a versão mais recente (HTTP ${response.status}).`,
      };
    }

    const json = (await response.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    const tag = String(json.tag_name || '').trim();
    const title = String(json.name || '').trim();
    const body = String(json.body || '').trim();

    const verRegex = /v?(\d+\.\d+\.\d+(?:\.\d+)?)/i;
    const tagMatch = verRegex.exec(tag);
    const titleMatch = verRegex.exec(title);
    const bodyMatch = verRegex.exec(body);
    const version = (tagMatch?.[1] || titleMatch?.[1] || bodyMatch?.[1] || null);

    const buildMatch = /versionCode\s*[:=]\s*(\d+)/i.exec(body);
    const buildCode = buildMatch ? Number(buildMatch[1]) : null;

    const apkAsset = (json.assets || []).find(
      (a) => a.name === 'NutriFlow-Android.apk',
    );
    const downloadUrl = apkAsset?.browser_download_url || APK_LATEST_DOWNLOAD_URL;

    const release: RemoteApkReleaseInfo = {
      version,
      buildCode,
      tagName: tag || (version ? `v${version}` : 'latest-apk'),
      title: title || 'NutriFlow Android APK',
      publishedAt: json.published_at || null,
      downloadUrl,
    };

    cachedRelease = { at: Date.now(), data: release };
    return { ok: true, release };
  } catch {
    return {
      ok: false,
      errorMessage:
        'Não foi possível verificar atualizações agora (sem internet ou servidor indisponível). Você pode tentar novamente ou baixar pelo link direto.',
    };
  }
}

export async function downloadAndLaunchAndroidInstaller(
  url: string = APK_LATEST_DOWNLOAD_URL,
  useCachedIfRecent = false,
): Promise<{ status: 'installer_opened' | 'permission_required'; message: string }> {
  if (!isRunningInCapacitorNative()) {
    throw new Error('Instalador nativo disponível apenas no aplicativo Android.');
  }
  const result = await AppUpdateNative.downloadAndInstallApk({
    url,
    useCachedIfRecent,
  });
  return {
    status: result.status,
    message:
      result.message ||
      (result.status === 'permission_required'
        ? "Permita 'Instalar apps desconhecidos' na tela aberta e toque novamente."
        : 'Instalador do Android aberto para confirmar a atualização.'),
  };
}
