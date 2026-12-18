import type { AppState, ExportActionMode, FeedbackCallback, NutritionTargets } from '../types/nutriflow';
import { formatDateBR, getTodayISO, type MonthlyProgressSummary } from './calculations';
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
  onFeedback: FeedbackCallback,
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
      'download',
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
      onFeedback('Arquivo Pronto', `Escolha onde salvar ${filename} no dispositivo.`, 'download');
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
  onFeedback: FeedbackCallback,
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
        onFeedback(
          'Arquivo Pronto',
          `Escolha "Salvar no dispositivo" ou onde deseja guardar ${filename}.`,
          'download',
        );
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
    onFeedback(
      'Download Iniciado',
      `Verifique a pasta Downloads do dispositivo (${filename}).`,
      'download',
    );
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

export async function exportBackupJson(
  state: AppState,
  onFeedback: FeedbackCallback,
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

function renderMonthlyReportCanvas(
  summary: MonthlyProgressSummary,
  userName: string,
  targets: NutritionTargets,
  hasSupplements: boolean,
): HTMLCanvasElement {
  const W = 1080;
  const H = 1360;
  const PAD = 56;
  const CARD_X = PAD;
  const CARD_W = W - PAD * 2;
  const CARD_Y = 48;
  const CARD_H = H - 96;
  const INNER_X = CARD_X + 44;
  const INNER_W = CARD_W - 88;
  const FONT = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível');

  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#13151a');
  bgGrad.addColorStop(0.5, '#171a21');
  bgGrad.addColorStop(1, '#13151a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 36);
  ctx.fillStyle = '#1b1e26';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#262a35';
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, CARD_X, CARD_Y, CARD_W, CARD_H, 36);
  ctx.clip();
  const topBarGrad = ctx.createLinearGradient(CARD_X, 0, CARD_X + CARD_W, 0);
  topBarGrad.addColorStop(0, '#a796ff');
  topBarGrad.addColorStop(0.5, '#6350f2');
  topBarGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = topBarGrad;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, 10);
  ctx.restore();

  let y = CARD_Y + 52;
  ctx.textBaseline = 'top';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = '#a796ff';
  ctx.fillText('NutriFlow · Relatório Mensal de Evolução', INNER_X, y);

  ctx.font = `800 40px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${summary.monthLabel}`, INNER_X, y + 32);

  ctx.textAlign = 'right';
  ctx.font = `700 20px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(userName || 'Usuário', INNER_X + INNER_W, y + 8);
  ctx.font = `600 18px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`Gerado em ${formatDateBR(getTodayISO())}`, INNER_X + INNER_W, y + 38);
  ctx.textAlign = 'left';

  y += 102;
  ctx.strokeStyle = '#262a35';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(INNER_X, y);
  ctx.lineTo(INNER_X + INNER_W, y);
  ctx.stroke();

  // Resumo geral em 4 blocos
  y += 28;
  const col4W = (INNER_W - 48) / 4;
  const weightDeltaText =
    summary.weightDelta !== null
      ? `${summary.weightDelta > 0 ? '+' : ''}${summary.weightDelta.toFixed(1)} kg`
      : summary.endWeight !== null
        ? `${summary.endWeight.toFixed(1)} kg`
        : '--';

  const topStats = [
    {
      label: 'DIAS ATIVOS',
      val: `${summary.activeDays}/${summary.totalDaysInMonth}`,
      color: '#a796ff',
    },
    {
      label: 'PESO NO MÊS',
      val: weightDeltaText,
      color: '#38bdf8',
    },
    {
      label: 'DIAS PERFEITOS',
      val: `${summary.perfectDays}`,
      color: '#fbbf24',
    },
    {
      label: 'PESAGENS',
      val: `${summary.weightCount}`,
      color: '#ffffff',
    },
  ];

  topStats.forEach((st, idx) => {
    const bx = INNER_X + idx * (col4W + 16);
    drawRoundedRect(ctx, bx, y, col4W, 118, 20);
    ctx.fillStyle = '#161920';
    ctx.fill();
    ctx.strokeStyle = '#262a35';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const cx = bx + col4W / 2;
    ctx.textAlign = 'center';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(st.label, cx, y + 24);
    ctx.font = `900 32px ${FONT}`;
    ctx.fillStyle = st.color;
    ctx.fillText(st.val, cx, y + 54);
  });
  ctx.textAlign = 'left';

  // Médias diárias
  y += 150;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('MÉDIAS DIÁRIAS NOS DIAS REGISTRADOS', INNER_X, y);
  y += 32;

  const halfW = (INNER_W - 20) / 2;
  const avgCards = [
    {
      title: 'Calorias Médias',
      val: summary.foodLoggedDays > 0 ? `${summary.avgCalories} kcal` : '--',
      sub: `Meta atual: ${targets.targetCalories} kcal/dia`,
      color: '#a796ff',
      bg: 'rgba(55, 48, 163, 0.30)',
      border: 'rgba(139, 124, 248, 0.38)',
    },
    {
      title: 'Água Média',
      val: summary.waterLoggedDays > 0 ? `${summary.avgWater} ml` : '--',
      sub: `Meta atual: ${targets.waterTarget} ml/dia`,
      color: '#38bdf8',
      bg: 'rgba(12, 74, 110, 0.3)',
      border: 'rgba(56, 189, 248, 0.35)',
    },
    {
      title: 'Proteína Média',
      val: summary.foodLoggedDays > 0 ? `${summary.avgProtein} g` : '--',
      sub: `Meta atual: ${targets.proteinGrams} g/dia`,
      color: '#fb7185',
      bg: 'rgba(136, 19, 55, 0.25)',
      border: 'rgba(244, 63, 94, 0.32)',
    },
    {
      title: 'Carbo / Gordura Médios',
      val: summary.foodLoggedDays > 0 ? `${summary.avgCarbs}g · ${summary.avgFat}g` : '--',
      sub: `Metas: ${targets.carbGrams}g C · ${targets.fatGrams}g G`,
      color: '#fbbf24',
      bg: 'rgba(120, 53, 15, 0.24)',
      border: 'rgba(245, 158, 11, 0.32)',
    },
  ];

  avgCards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = INNER_X + col * (halfW + 20);
    const cy = y + row * 150;
    drawRoundedRect(ctx, cx, cy, halfW, 132, 22);
    ctx.fillStyle = c.bg;
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = c.color;
    ctx.fillText(c.title, cx + 24, cy + 20);
    ctx.font = `900 34px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(c.val, cx + 24, cy + 50);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(c.sub, cx + 24, cy + 94);
  });

  // Consistência de Metas
  y += 322;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('DIAS DENTRO DAS METAS NO MÊS', INNER_X, y);
  y += 32;

  drawRoundedRect(ctx, INNER_X, y, INNER_W, 250, 24);
  ctx.fillStyle = '#161920';
  ctx.fill();
  ctx.strokeStyle = '#262a35';
  ctx.stroke();

  const rows = [
    { label: 'Calorias dentro da faixa (±10%)', count: summary.caloriesHitDays, total: summary.totalDaysInMonth, color: '#a796ff' },
    { label: 'Meta de proteínas atingida', count: summary.proteinHitDays, total: summary.totalDaysInMonth, color: '#fb7185' },
    { label: 'Meta de água 100% concluída', count: summary.waterHitDays, total: summary.totalDaysInMonth, color: '#38bdf8' },
  ];
  if (hasSupplements) {
    rows.push({
      label: 'Checklist de suplementos completo',
      count: summary.supplementCompleteDays,
      total: summary.totalDaysInMonth,
      color: '#fbbf24',
    });
  }

  rows.forEach((r, idx) => {
    const ry = y + 26 + idx * 54;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(r.label, INNER_X + 28, ry);
    ctx.textAlign = 'right';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillStyle = r.color;
    ctx.fillText(`${r.count} dias`, INNER_X + INNER_W - 28, ry);
    ctx.textAlign = 'left';

    const barY = ry + 30;
    const barW = INNER_W - 56;
    drawRoundedRect(ctx, INNER_X + 28, barY, barW, 10, 5);
    ctx.fillStyle = '#1b1e26';
    ctx.fill();
    const fillW = Math.max(0, Math.min(barW, (barW * r.count) / Math.max(1, r.total)));
    if (fillW > 0) {
      drawRoundedRect(ctx, INNER_X + 28, barY, Math.max(10, fillW), 10, 5);
      ctx.fillStyle = r.color;
      ctx.fill();
    }
  });

  // Evolução de peso no mês
  y += 276;
  drawRoundedRect(ctx, INNER_X, y, INNER_W, 104, 22);
  ctx.fillStyle = '#161920';
  ctx.fill();
  ctx.strokeStyle = '#262a35';
  ctx.stroke();

  ctx.font = `700 18px ${FONT}`;
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('RESUMO DE PESO NO MÊS', INNER_X + 28, y + 22);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  const weightLine =
    summary.startWeight !== null && summary.endWeight !== null
      ? `Início: ${summary.startWeight.toFixed(1)} kg  ·  Última pesagem: ${summary.endWeight.toFixed(1)} kg  ·  Variação: ${weightDeltaText}`
      : 'Nenhuma pesagem registrada neste mês.';
  ctx.fillText(weightLine, INNER_X + 28, y + 54);

  ctx.font = `600 17px ${FONT}`;
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText(
    'NutriFlow · Relatório mensal de acompanhamento pessoal',
    W / 2,
    CARD_Y + CARD_H - 42,
  );
  ctx.textAlign = 'left';

  return canvas;
}

export async function exportMonthlyReportPng(
  summary: MonthlyProgressSummary,
  userName: string,
  targets: NutritionTargets,
  hasSupplements: boolean,
  onFeedback: FeedbackCallback,
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  const canvas = renderMonthlyReportCanvas(summary, userName, targets, hasSupplements);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png', 1.0),
  );
  if (!blob) throw new Error('Falha ao gerar PNG mensal');
  await triggerMobileFileDownload(
    blob,
    `nutriflow-mensal-${summary.monthKey}.png`,
    'image/png',
    onFeedback,
    mode,
  );
}

export async function exportMonthlyReportTxt(
  summary: MonthlyProgressSummary,
  userName: string,
  targets: NutritionTargets,
  hasSupplements: boolean,
  onFeedback: FeedbackCallback,
  mode: ExportActionMode = 'save_and_share',
): Promise<void> {
  const lines = [
    `NUTRIFLOW - RELATÓRIO MENSAL (${summary.monthLabel})`,
    `Usuário: ${userName || 'Usuário'}`,
    `Gerado em: ${formatDateBR(getTodayISO())}`,
    `Dias com registro no mês: ${summary.activeDays} de ${summary.totalDaysInMonth}`,
    '',
    'MÉDIAS DIÁRIAS:',
    `- Calorias: ${summary.foodLoggedDays > 0 ? `${summary.avgCalories} kcal` : '--'} (Meta: ${targets.targetCalories} kcal)`,
    `- Proteínas: ${summary.foodLoggedDays > 0 ? `${summary.avgProtein} g` : '--'} (Meta: ${targets.proteinGrams} g)`,
    `- Carboidratos: ${summary.foodLoggedDays > 0 ? `${summary.avgCarbs} g` : '--'} (Meta: ${targets.carbGrams} g)`,
    `- Gorduras: ${summary.foodLoggedDays > 0 ? `${summary.avgFat} g` : '--'} (Meta: ${targets.fatGrams} g)`,
    `- Água: ${summary.waterLoggedDays > 0 ? `${summary.avgWater} ml` : '--'} (Meta: ${targets.waterTarget} ml)`,
    '',
    'METAS CONCLUÍDAS NO MÊS:',
    `- Calorias na faixa: ${summary.caloriesHitDays} dias`,
    `- Proteína batida: ${summary.proteinHitDays} dias`,
    `- Água 100%: ${summary.waterHitDays} dias`,
    `- Dias perfeitos (3/3): ${summary.perfectDays} dias`,
    ...(hasSupplements ? [`- Suplementos completos: ${summary.supplementCompleteDays} dias`] : []),
    '',
    'PESO NO MÊS:',
    summary.startWeight !== null && summary.endWeight !== null
      ? `- Início: ${summary.startWeight.toFixed(1)} kg | Última: ${summary.endWeight.toFixed(1)} kg | Variação: ${summary.weightDelta !== null ? `${summary.weightDelta > 0 ? '+' : ''}${summary.weightDelta.toFixed(1)} kg` : '--'}`
      : '- Sem pesagens registradas neste mês.',
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  await triggerMobileFileDownload(
    blob,
    `nutriflow-mensal-${summary.monthKey}.txt`,
    'text/plain',
    onFeedback,
    mode,
  );
}
