import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { formatDateBR, getTodayISO } from './calculations';
import { isRunningInCapacitorNative } from './notifications';

interface CapacitorFilesystemPlugin {
  requestPermissions?: () => Promise<{ publicStorage?: string }>;
  writeFile: (opts: {
    path: string;
    data: string;
    directory: string;
    recursive?: boolean;
  }) => Promise<{ uri: string }>;
}

interface CapacitorSharePlugin {
  share: (opts: {
    title?: string;
    text?: string;
    url?: string;
    files?: string[];
    dialogTitle?: string;
  }) => Promise<unknown>;
}

interface CapacitorFilesGlobal {
  Plugins?: {
    Filesystem?: CapacitorFilesystemPlugin;
    Share?: CapacitorSharePlugin;
  };
}

function getCapacitorPlugins(): CapacitorFilesGlobal['Plugins'] | undefined {
  return (window as unknown as { Capacitor?: CapacitorFilesGlobal }).Capacitor?.Plugins;
}

function blobToBase64Data(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(blob);
  });
}

async function saveViaCapacitorNative(
  blob: Blob,
  filename: string,
  onFeedback: (title: string, message: string) => void,
): Promise<boolean> {
  const plugins = getCapacitorPlugins();
  const filesystem = plugins?.Filesystem;
  if (!filesystem) return false;

  const base64Data = await blobToBase64Data(blob);

  if (typeof filesystem.requestPermissions === 'function') {
    try {
      await filesystem.requestPermissions();
    } catch {
      // Android 11+ pode dispensar permissão para Documentos próprios do app
    }
  }

  // 1. Tenta salvar diretamente na pasta Documentos/NutriFlow do dispositivo
  try {
    const saved = await filesystem.writeFile({
      path: `NutriFlow/${filename}`,
      data: base64Data,
      directory: 'DOCUMENTS',
      recursive: true,
    });
    onFeedback(
      'Arquivo Salvo no Celular',
      `Salvo em Documentos/NutriFlow/${filename}.`,
    );

    if (plugins?.Share && saved?.uri) {
      try {
        await plugins.Share.share({
          title: filename,
          url: saved.uri,
          dialogTitle: 'Abrir ou compartilhar ficha',
        });
      } catch {
        // Usuário fechou o menu de compartilhamento; arquivo já está salvo em Documentos
      }
    }
    return true;
  } catch {
    // Fallback para Cache + Share nativo se o Android bloquear escrita direta em DOCUMENTS
  }

  // 2. Fallback: salva no Cache do app e abre menu nativo do Android para guardar/enviar
  try {
    const cached = await filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: 'CACHE',
      recursive: true,
    });
    if (plugins?.Share && cached?.uri) {
      await plugins.Share.share({
        title: filename,
        url: cached.uri,
        dialogTitle: 'Salvar ou compartilhar ficha',
      });
      onFeedback('Arquivo Pronto', `Escolha onde salvar ${filename} no dispositivo.`);
      return true;
    }
  } catch {
    // Continua para os fallbacks WebView
  }

  return false;
}

export async function triggerMobileFileDownload(
  blob: Blob,
  filename: string,
  mimeType: string,
  onFeedback: (title: string, message: string) => void,
): Promise<void> {
  // Caminho nativo dedicado quando rodando dentro do APK (Capacitor)
  if (isRunningInCapacitorNative()) {
    const handledNatively = await saveViaCapacitorNative(blob, filename, onFeedback);
    if (handledNatively) return;
  }

  // Caminho Web Share API (Chrome Android / iOS Safari)
  try {
    const file = new File([blob], filename, { type: mimeType });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({
        files: [file],
        title: filename,
      });
      onFeedback('Arquivo Pronto', `Escolha "Salvar no dispositivo" ou onde deseja guardar ${filename}.`);
      return;
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return;
  }

  // Caminho padrão via Blob URL (Desktop & navegadores modernos)
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 2000);
    onFeedback('Download Iniciado', `Verifique a pasta Downloads do dispositivo (${filename}).`);
    return;
  } catch {
    // Fallback below
  }

  // Fallback Data URI para WebViews antigos
  const reader = new FileReader();
  reader.onloadend = () => {
    const link = document.createElement('a');
    link.href = String(reader.result);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  reader.readAsDataURL(blob);
}

export async function exportNutritionPng(
  element: HTMLElement,
  onFeedback: (title: string, message: string) => void,
): Promise<void> {
  const canvas = await html2canvas(element, {
    backgroundColor: '#0f172a',
    scale: 2,
    useCORS: true,
    logging: false,
  });
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (blob) {
    await triggerMobileFileDownload(blob, `nutriflow-ficha-${getTodayISO()}.png`, 'image/png', onFeedback);
  }
}

export interface ReportExportSummary {
  name: string;
  weightText: string;
  heightText: string;
  idealWeightText: string;
  bmiValue: string;
  bmiLabel: string;
  targetCalories: string;
  metabolicDetails: string;
  waterText: string;
  proteinText: string;
  carbsText: string;
  fatText: string;
  advice: string;
  eatMore: string;
  avoid: string;
}

export async function exportNutritionPdf(
  summary: ReportExportSummary,
  onFeedback: (title: string, message: string) => void,
): Promise<void> {
  const doc = new jsPDF();
  doc.setFontSize(18);
  doc.text('NutriFlow - Ficha Nutricional & IMC', 14, 20);
  doc.setFontSize(11);
  doc.text(`Nome: ${summary.name} | Emitido em: ${formatDateBR(getTodayISO())}`, 14, 30);
  doc.text(`Peso: ${summary.weightText} | Altura: ${summary.heightText} | Peso Ideal: ${summary.idealWeightText}`, 14, 38);
  doc.text(`IMC: ${summary.bmiValue} (${summary.bmiLabel})`, 14, 48);
  doc.text(`Meta Calórica: ${summary.targetCalories} kcal/dia (${summary.metabolicDetails})`, 14, 58);
  doc.text(`Ingestão de Água: ${summary.waterText}`, 14, 68);
  doc.text(`Proteínas: ${summary.proteinText}`, 14, 78);
  doc.text(`Carboidratos: ${summary.carbsText}`, 14, 86);
  doc.text(`Gorduras: ${summary.fatText}`, 14, 94);
  const splitAdvice = doc.splitTextToSize(`Estratégia: ${summary.advice}`, 180);
  doc.text(splitAdvice, 14, 106);

  const pdfBlob = doc.output('blob');
  await triggerMobileFileDownload(pdfBlob, `nutriflow-ficha-${getTodayISO()}.pdf`, 'application/pdf', onFeedback);
}

export async function exportNutritionTxt(
  summary: ReportExportSummary,
  onFeedback: (title: string, message: string) => void,
): Promise<void> {
  const lines = [
    'NUTRIFLOW - FICHA NUTRICIONAL & IMC',
    `Emitido em: ${formatDateBR(getTodayISO())}`,
    `Nome: ${summary.name}`,
    `Peso: ${summary.weightText} | Altura: ${summary.heightText}`,
    `Faixa de Peso Ideal: ${summary.idealWeightText}`,
    `IMC: ${summary.bmiValue} (${summary.bmiLabel})`,
    `Meta Calórica: ${summary.targetCalories} kcal/dia`,
    `Metabolismo: ${summary.metabolicDetails}`,
    `Água Diária: ${summary.waterText}`,
    `Proteínas: ${summary.proteinText}`,
    `Carboidratos: ${summary.carbsText}`,
    `Gorduras: ${summary.fatText}`,
    '',
    `Estratégia: ${summary.advice}`,
    `Priorizar: ${summary.eatMore}`,
    `Evitar/Reduzir: ${summary.avoid}`,
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  await triggerMobileFileDownload(blob, `nutriflow-ficha-${getTodayISO()}.txt`, 'text/plain', onFeedback);
}
