import { jsPDF } from 'jspdf';
import type { AppState, ExportActionMode } from '../types/nutriflow';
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
  mode: ExportActionMode = 'save_and_share',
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

    if (mode === 'save_and_share' && plugins?.Share && saved?.uri) {
      try {
        await plugins.Share.share({
          title: filename,
          url: saved.uri,
          dialogTitle: 'Abrir ou compartilhar arquivo',
        });
      } catch {
        // Usuário fechou o menu de compartilhamento; arquivo já está salvo
      }
    }
    return true;
  } catch {
    // Fallback para Cache + Share nativo
  }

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
        dialogTitle: 'Salvar ou compartilhar arquivo',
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
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  if (isRunningInCapacitorNative()) {
    const handledNatively = await saveViaCapacitorNative(blob, filename, onFeedback, mode);
    if (handledNatively) return;
  }

  if (mode === 'save_and_share') {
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
  }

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

export interface ReportExportSummary {
  name: string;
  weightText: string;
  heightText: string;
  ageText: string;
  idealWeightText: string;
  bmiValue: string;
  bmiLabel: string;
  bmiPointerPct: number;
  goalBadge: string;
  targetCalories: string;
  metabolicDetails: string;
  waterText: string;
  waterLitresText: string;
  waterMlText: string;
  waterCupsText: string;
  proteinText: string;
  carbsText: string;
  fatText: string;
  proteinGrams: string;
  carbsGrams: string;
  fatGrams: string;
  proteinSub: string;
  carbsSub: string;
  fatSub: string;
  advice: string;
  eatMore: string;
  avoid: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function getBmiBadgeColors(bmiVal: number): { bg: string; border: string; text: string } {
  if (bmiVal < 18.5) return { bg: 'rgba(14,165,233,0.18)', border: 'rgba(56,189,248,0.45)', text: '#7dd3fc' };
  if (bmiVal < 25) return { bg: 'rgba(16,185,129,0.18)', border: 'rgba(52,211,153,0.45)', text: '#6ee7b7' };
  if (bmiVal < 30) return { bg: 'rgba(245,158,11,0.18)', border: 'rgba(251,191,36,0.45)', text: '#fcd34d' };
  if (bmiVal < 35) return { bg: 'rgba(249,115,22,0.18)', border: 'rgba(251,146,60,0.45)', text: '#fdba74' };
  return { bg: 'rgba(244,63,94,0.18)', border: 'rgba(251,113,133,0.45)', text: '#fda4af' };
}

function renderNutritionReportCanvas(summary: ReportExportSummary): HTMLCanvasElement {
  const W = 1080;
  const PAD = 56;
  const CARD_X = PAD;
  const CARD_W = W - PAD * 2;
  const INNER_X = CARD_X + 44;
  const INNER_W = CARD_W - 88;
  const FONT = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

  // Pré-cálculo das linhas de texto para altura dinâmica exata
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Canvas indisponível');

  mCtx.font = `500 22px ${FONT}`;
  const adviceLines = wrapCanvasLines(mCtx, summary.advice, INNER_W - 56);
  const colW = (INNER_W - 72) / 2;
  mCtx.font = `500 20px ${FONT}`;
  const eatMoreLines = wrapCanvasLines(mCtx, summary.eatMore, colW - 36);
  const avoidLines = wrapCanvasLines(mCtx, summary.avoid, colW - 36);
  const tipsRowsHeight = Math.max(eatMoreLines.length, avoidLines.length) * 28 + 70;
  const strategyBoxH = 74 + adviceLines.length * 30 + 24 + tipsRowsHeight + 28;

  const H = Math.max(1420, 1080 + strategyBoxH + 110);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível');

  // 1. Fundo principal slate-950 -> slate-900
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#020617');
  bgGrad.addColorStop(0.5, '#0b1222');
  bgGrad.addColorStop(1, '#020617');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Brilhos sutis do tema NutriFlow
  const glowLeft = ctx.createRadialGradient(160, 140, 10, 160, 140, 420);
  glowLeft.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  glowLeft.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, W, H);

  const glowRight = ctx.createRadialGradient(W - 140, 320, 10, W - 140, 320, 380);
  glowRight.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
  glowRight.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, W, H);

  // 2. Cartão principal da ficha
  const CARD_Y = 48;
  const CARD_H = H - 96;
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 36);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  // Faixa superior gradiente (clippada dentro do cartão)
  ctx.save();
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 36);
  ctx.clip();
  const topBarGrad = ctx.createLinearGradient(CARD_X, 0, CARD_X + CARD_W, 0);
  topBarGrad.addColorStop(0, '#34d399');
  topBarGrad.addColorStop(0.5, '#2dd4bf');
  topBarGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = topBarGrad;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, 10);
  ctx.restore();

  // 3. Cabeçalho da marca + usuário
  let y = CARD_Y + 50;

  // Ícone NutriFlow (quadrado esmeralda com linha de pulso)
  const logoGrad = ctx.createLinearGradient(INNER_X, y, INNER_X + 64, y + 64);
  logoGrad.addColorStop(0, '#10b981');
  logoGrad.addColorStop(1, '#2dd4bf');
  drawRoundedRect(ctx, INNER_X, y, 64, 64, 18);
  ctx.fillStyle = logoGrad;
  ctx.fill();

  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(INNER_X + 12, y + 34);
  ctx.lineTo(INNER_X + 21, y + 34);
  ctx.lineTo(INNER_X + 27, y + 20);
  ctx.lineTo(INNER_X + 35, y + 46);
  ctx.lineTo(INNER_X + 42, y + 28);
  ctx.lineTo(INNER_X + 47, y + 34);
  ctx.lineTo(INNER_X + 52, y + 34);
  ctx.stroke();

  // Meta e data alinhadas à direita
  const badgeText = summary.goalBadge;
  ctx.font = `700 18px ${FONT}`;
  const badgeW = Math.min(340, ctx.measureText(badgeText).width + 32);

  // Texto da marca & nome do usuário
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = '#34d399';
  ctx.textBaseline = 'top';
  ctx.fillText('NutriFlow · Ficha Nutricional & IMC', INNER_X + 84, y + 2);

  ctx.font = `800 38px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  const maxNameW = Math.max(200, INNER_W - badgeW - 110);
  let displayName = summary.name;
  while (ctx.measureText(displayName).width > maxNameW && displayName.length > 3) {
    displayName = `${displayName.slice(0, -2)}…`;
  }
  ctx.fillText(displayName, INNER_X + 84, y + 30);

  ctx.textAlign = 'right';
  ctx.font = `700 18px ${FONT}`;
  drawRoundedRect(ctx, INNER_X + INNER_W - badgeW, y + 2, badgeW, 34, 10);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#6ee7b7';
  ctx.fillText(badgeText, INNER_X + INNER_W - 16, y + 9);

  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`Emitido em ${formatDateBR(getTodayISO())}`, INNER_X + INNER_W, y + 46);
  ctx.textAlign = 'left';

  y += 96;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(INNER_X, y);
  ctx.lineTo(INNER_X + INNER_W, y);
  ctx.stroke();

  // 4. Dados corporais (4 colunas)
  y += 28;
  drawRoundedRect(ctx, INNER_X, y, INNER_W, 104, 22);
  ctx.fillStyle = '#070d1b';
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  const stats = [
    { label: 'PESO ATUAL', val: summary.weightText, color: '#ffffff' },
    { label: 'ALTURA', val: summary.heightText, color: '#ffffff' },
    { label: 'IDADE', val: summary.ageText, color: '#ffffff' },
    { label: 'PESO IDEAL', val: summary.idealWeightText, color: '#34d399' },
  ];
  const statW = INNER_W / 4;
  ctx.textAlign = 'center';
  stats.forEach((st, idx) => {
    const cx = INNER_X + statW * idx + statW / 2;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(st.label, cx, y + 22);
    ctx.font = `800 25px ${FONT}`;
    ctx.fillStyle = st.color;
    ctx.fillText(st.val, cx, y + 50);
  });
  ctx.textAlign = 'left';

  // 5. Card do IMC + barra colorida
  y += 130;
  drawRoundedRect(ctx, INNER_X, y, INNER_W, 200, 24);
  ctx.fillStyle = '#070d1b';
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('ÍNDICE DE MASSA CORPORAL (IMC)', INNER_X + 28, y + 24);

  ctx.font = `900 54px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(summary.bmiValue, INNER_X + 28, y + 54);
  const bmiNumWidth = ctx.measureText(summary.bmiValue).width;

  const bmiStyle = getBmiBadgeColors(Number(summary.bmiValue) || 22);
  ctx.font = `700 19px ${FONT}`;
  const labelW = ctx.measureText(summary.bmiLabel).width + 32;
  drawRoundedRect(ctx, INNER_X + 44 + bmiNumWidth, y + 66, labelW, 36, 18);
  ctx.fillStyle = bmiStyle.bg;
  ctx.fill();
  ctx.strokeStyle = bmiStyle.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = bmiStyle.text;
  ctx.fillText(summary.bmiLabel, INNER_X + 60 + bmiNumWidth, y + 74);

  ctx.textAlign = 'right';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Faixa Saudável OMS', INNER_X + INNER_W - 28, y + 28);
  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('18,5 a 24,9 kg/m²', INNER_X + INNER_W - 28, y + 54);
  ctx.textAlign = 'left';

  // Barra segmentada do IMC
  const gaugeX = INNER_X + 28;
  const gaugeY = y + 132;
  const gaugeW = INNER_W - 56;
  const gaugeH = 18;
  const segments = [
    { pct: 0.185, color: '#38bdf8' },
    { pct: 0.265, color: '#10b981' },
    { pct: 0.20, color: '#fbbf24' },
    { pct: 0.175, color: '#f97316' },
    { pct: 0.175, color: '#e11d48' },
  ];
  ctx.save();
  drawRoundedRect(ctx, gaugeX, gaugeY, gaugeW, gaugeH, 9);
  ctx.clip();
  let curX = gaugeX;
  for (const seg of segments) {
    const sw = gaugeW * seg.pct;
    ctx.fillStyle = seg.color;
    ctx.fillRect(curX, gaugeY, sw + 1, gaugeH);
    curX += sw;
  }
  ctx.restore();

  // Ponteiro do IMC
  const ptrX = gaugeX + (gaugeW * Math.min(96, Math.max(4, summary.bmiPointerPct))) / 100;
  drawRoundedRect(ctx, ptrX - 9, gaugeY - 7, 18, 32, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#020617';
  ctx.stroke();

  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('<18.5 Abaixo', gaugeX, gaugeY + 32);
  ctx.textAlign = 'center';
  ctx.fillText('18.5 Normal', gaugeX + gaugeW * 0.32, gaugeY + 32);
  ctx.fillText('25 Sobrepeso', gaugeX + gaugeW * 0.56, gaugeY + 32);
  ctx.textAlign = 'right';
  ctx.fillText('30+ Obesidade', gaugeX + gaugeW, gaugeY + 32);
  ctx.textAlign = 'left';

  // 6. Cards de Meta Calórica & Água
  y += 226;
  const halfW = (INNER_W - 24) / 2;

  // Card Calorias
  drawRoundedRect(ctx, INNER_X, y, halfW, 166, 24);
  ctx.fillStyle = 'rgba(6, 78, 59, 0.35)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.38)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('META CALÓRICA DIÁRIA', INNER_X + 26, y + 26);

  ctx.font = `900 48px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(summary.targetCalories, INNER_X + 26, y + 60);
  const calW = ctx.measureText(summary.targetCalories).width;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('kcal / dia', INNER_X + 36 + calW, y + 82);

  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(summary.metabolicDetails, INNER_X + 26, y + 124);

  // Card Água
  const waterX = INNER_X + halfW + 24;
  drawRoundedRect(ctx, waterX, y, halfW, 166, 24);
  ctx.fillStyle = 'rgba(12, 74, 110, 0.35)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.stroke();

  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('INGESTÃO DE ÁGUA', waterX + 26, y + 26);

  ctx.font = `900 48px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(summary.waterLitresText, waterX + 26, y + 60);
  const wlW = ctx.measureText(summary.waterLitresText).width;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`(${summary.waterMlText})`, waterX + 36 + wlW, y + 82);

  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(summary.waterCupsText, waterX + 26, y + 124);

  // 7. Macronutrientes (3 colunas)
  y += 196;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('DISTRIBUIÇÃO DIÁRIA DE MACRONUTRIENTES', INNER_X, y);
  y += 30;

  const macroW = (INNER_W - 36) / 3;
  const macros = [
    {
      label: 'Proteínas',
      val: summary.proteinGrams,
      sub: summary.proteinSub,
      bg: 'rgba(136, 19, 55, 0.25)',
      border: 'rgba(244, 63, 94, 0.35)',
      titleColor: '#fb7185',
      subColor: '#fda4af',
    },
    {
      label: 'Carboidratos',
      val: summary.carbsGrams,
      sub: summary.carbsSub,
      bg: 'rgba(120, 53, 15, 0.25)',
      border: 'rgba(245, 158, 11, 0.35)',
      titleColor: '#fbbf24',
      subColor: '#fcd34d',
    },
    {
      label: 'Gorduras',
      val: summary.fatGrams,
      sub: summary.fatSub,
      bg: 'rgba(49, 46, 129, 0.28)',
      border: 'rgba(129, 140, 248, 0.35)',
      titleColor: '#818cf8',
      subColor: '#a5b4fc',
    },
  ];

  ctx.textAlign = 'center';
  macros.forEach((m, idx) => {
    const mx = INNER_X + idx * (macroW + 18);
    drawRoundedRect(ctx, mx, y, macroW, 134, 22);
    ctx.fillStyle = m.bg;
    ctx.fill();
    ctx.strokeStyle = m.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const cx = mx + macroW / 2;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = m.titleColor;
    ctx.fillText(m.label, cx, y + 20);

    ctx.font = `900 38px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(m.val, cx, y + 50);

    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = m.subColor;
    ctx.fillText(m.sub, cx, y + 96);
  });
  ctx.textAlign = 'left';

  // 8. Estratégia & Recomendações
  y += 162;
  drawRoundedRect(ctx, INNER_X, y, INNER_W, strategyBoxH, 24);
  ctx.fillStyle = '#070d1b';
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('ESTRATÉGIA & PORÇÕES PRÁTICAS', INNER_X + 28, y + 24);

  let textY = y + 60;
  ctx.font = `500 22px ${FONT}`;
  ctx.fillStyle = '#cbd5e1';
  for (const line of adviceLines) {
    ctx.fillText(line, INNER_X + 28, textY);
    textY += 30;
  }

  const tipsY = textY + 14;
  const tipBoxW = (INNER_W - 72) / 2;

  // Box Priorizar
  drawRoundedRect(ctx, INNER_X + 28, tipsY, tipBoxW, tipsRowsHeight, 18);
  ctx.fillStyle = 'rgba(6, 78, 59, 0.38)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.3)';
  ctx.stroke();

  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('Priorizar no dia a dia:', INNER_X + 46, tipsY + 18);
  ctx.font = `500 20px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  eatMoreLines.forEach((line, idx) => {
    ctx.fillText(line, INNER_X + 46, tipsY + 48 + idx * 28);
  });

  // Box Evitar
  const avoidX = INNER_X + 28 + tipBoxW + 16;
  drawRoundedRect(ctx, avoidX, tipsY, tipBoxW, tipsRowsHeight, 18);
  ctx.fillStyle = 'rgba(136, 19, 55, 0.32)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)';
  ctx.stroke();

  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = '#fb7185';
  ctx.fillText('Evitar ou reduzir:', avoidX + 18, tipsY + 18);
  ctx.font = `500 20px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  avoidLines.forEach((line, idx) => {
    ctx.fillText(line, avoidX + 18, tipsY + 48 + idx * 28);
  });

  // 9. Rodapé da ficha
  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText(
    'NutriFlow · Ficha gerada para acompanhamento nutricional pessoal',
    W / 2,
    CARD_Y + CARD_H - 42,
  );
  ctx.textAlign = 'left';

  return canvas;
}

export async function exportNutritionPng(
  summary: ReportExportSummary,
  onFeedback: (title: string, message: string) => void,
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  const canvas = renderNutritionReportCanvas(summary);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png', 1.0),
  );
  if (!blob) {
    throw new Error('Falha ao gerar imagem PNG');
  }
  await triggerMobileFileDownload(
    blob,
    `nutriflow-ficha-${getTodayISO()}.png`,
    'image/png',
    onFeedback,
    mode,
  );
}

export async function exportNutritionPdf(
  summary: ReportExportSummary,
  onFeedback: (title: string, message: string) => void,
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  const canvas = renderNutritionReportCanvas(summary);
  const imgData = canvas.toDataURL('image/png', 1.0);

  const pageW = 210;
  const pageH = Math.round((pageW * canvas.height) / canvas.width);

  const doc = new jsPDF({
    orientation: pageH >= pageW ? 'portrait' : 'landscape',
    unit: 'mm',
    format: [pageW, pageH],
  });

  doc.setFillColor(2, 6, 23);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.addImage(imgData, 'PNG', 0, 0, pageW, pageH, undefined, 'FAST');

  const pdfBlob = doc.output('blob');
  await triggerMobileFileDownload(
    pdfBlob,
    `nutriflow-ficha-${getTodayISO()}.pdf`,
    'application/pdf',
    onFeedback,
    mode,
  );
}

export async function exportNutritionTxt(
  summary: ReportExportSummary,
  onFeedback: (title: string, message: string) => void,
  mode: ExportActionMode = 'save_and_share',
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
  await triggerMobileFileDownload(
    blob,
    `nutriflow-ficha-${getTodayISO()}.txt`,
    'text/plain',
    onFeedback,
    mode,
  );
}

export async function exportBackupJson(
  state: AppState,
  onFeedback: (title: string, message: string) => void,
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  const payload = {
    app: 'NutriFlow',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  await triggerMobileFileDownload(
    blob,
    `nutriflow-backup-${getTodayISO()}.json`,
    'application/json',
    onFeedback,
    mode,
  );
}
