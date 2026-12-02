import {
  BarcodeFormat,
  BarcodeScanner,
} from '@capacitor-mlkit/barcode-scanning';
import { isRunningInCapacitorNative } from './notifications';

export interface NativeScanOutcome {
  ok: boolean;
  code?: string;
  cancelled?: boolean;
  errorMessage?: string;
}

const FOOD_BARCODE_FORMATS = [
  BarcodeFormat.Ean13,
  BarcodeFormat.Ean8,
  BarcodeFormat.UpcA,
  BarcodeFormat.UpcE,
];

export async function scanFoodBarcodeNative(): Promise<NativeScanOutcome> {
  if (!isRunningInCapacitorNative()) {
    return {
      ok: false,
      errorMessage: 'Leitor de câmera disponível no aplicativo Android (APK).',
    };
  }

  try {
    const supported = await BarcodeScanner.isSupported();
    if (!supported.supported) {
      return {
        ok: false,
        errorMessage: 'Este aparelho não possui suporte de câmera compatível para leitura de código de barras.',
      };
    }

    // Garante módulo do Google Code Scanner se necessário (Android)
    try {
      const moduleCheck = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
      if (!moduleCheck.available) {
        await BarcodeScanner.installGoogleBarcodeScannerModule();
      }
    } catch {
      // Alguns aparelhos sem Play Services ainda podem tentar permissão de câmera direta
    }

    const { barcodes } = await BarcodeScanner.scan({
      formats: FOOD_BARCODE_FORMATS,
    });

    const first = barcodes?.[0];
    const value = (first?.rawValue || first?.displayValue || '').trim();
    if (!value) {
      return { ok: false, cancelled: true };
    }
    return { ok: true, code: value };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (
      msg.toLowerCase().includes('cancel') ||
      msg.toLowerCase().includes('canceled') ||
      msg.toLowerCase().includes('cancelled')
    ) {
      return { ok: false, cancelled: true };
    }

    // Fallback solicitando permissão explícita de câmera caso Play Services scan falhe
    try {
      const perm = await BarcodeScanner.checkPermissions();
      if (perm.camera !== 'granted') {
        const req = await BarcodeScanner.requestPermissions();
        if (req.camera !== 'granted') {
          return {
            ok: false,
            errorMessage: 'Permissão de câmera negada. Libere a câmera nas configurações do aplicativo ou digite o código.',
          };
        }
      }
    } catch {
      // Ignora erro secundário
    }

    return {
      ok: false,
      errorMessage: 'Não foi possível ler o código pela câmera neste momento. Você também pode digitar os números abaixo.',
    };
  }
}

export async function scanBarcodeFromImageFile(file: File): Promise<NativeScanOutcome> {
  try {
    const res = await BarcodeScanner.readBarcodesFromImage({
      blob: file,
      formats: FOOD_BARCODE_FORMATS,
    });
    const first = res.barcodes?.[0];
    const value = (first?.rawValue || first?.displayValue || '').trim();
    if (!value) {
      return {
        ok: false,
        errorMessage: 'Nenhum código de barras nítido foi detectado nessa foto.',
      };
    }
    return { ok: true, code: value };
  } catch {
    return {
      ok: false,
      errorMessage: 'Leitura por imagem não suportada neste navegador. Digite o código de barras manualmente.',
    };
  }
}
