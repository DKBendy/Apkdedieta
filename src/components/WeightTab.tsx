import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  Dumbbell,
  FileCode,
  Flame,
  Image as ImageIcon,
  Lock,
  Minus,
  Pencil,
  Plus,
  Ruler,
  Scale,
  Share2,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  BodyMeasurementLog,
  DayData,
  ExportActionMode,
  FeedbackCallback,
  NutritionTargets,
  ProgressPhotoEntry,
  SupplementItem,
  UserProfile,
  WeightLog,
  WorkoutLog,
} from '../types/nutriflow';
import {
  calculateNutritionTargets,
  classifyDayCompleteness,
  compute7DayMovingAverage,
  computeMonthlySummary,
  computeWeeklySummary,
  computeWeeklyWindowNutritionMetrics,
  formatDateBR,
  formatWeeklyBreakdownText,
  getBmiClassification,
  getDayWheySupplementExtras,
  getOffsetDateISO,
  getOffsetMonthKey,
  getTodayISO,
  type ConsistencyAchievement,
  type DayCompletenessStatus,
} from '../utils/calculations';
import {
  exportMonthlyReportPng,
  exportMonthlyReportTxt,
} from '../utils/exportFiles';
import { ProgressPhotosPanel } from './ProgressPhotosPanel';
import { ThemedDatePicker } from './ThemedPickers';
import { WorkoutModal } from './WorkoutFastingModals';

export type EvolutionAnchorSection =
  | 'summary'
  | 'weight'
  | 'workouts'
  | 'measurements'
  | 'achievements';

interface WeightTabProps {
  weightLogs: WeightLog[];
  bodyMeasurements: BodyMeasurementLog[];
  days: Record<string, DayData>;
  todayISO?: string;
  targets: NutritionTargets;
  profile: UserProfile;
  supplements: SupplementItem[];
  achievements: ConsistencyAchievement[];
  heightCm: number;
  targetWeight?: number;
  workoutCalorieCredit?: boolean;
  cloudConnected?: boolean;
  photosRefreshNonce?: number;
  focusSectionSignal?: { section: EvolutionAnchorSection; nonce: number } | null;
  onSyncPhotoUpload?: (entry: ProgressPhotoEntry) => Promise<void>;
  onSyncPhotoDelete?: (id: string) => Promise<void>;
  onUpdateTargetWeight: (nextTarget?: number) => void;
  onAddWeightLog: (log: WeightLog, options?: { waistCm?: number }) => void;
  onEditWeightLog: (index: number, updated: WeightLog) => void;
  onDeleteWeightLog: (index: number) => void;
  onAddBodyMeasurement: (entry: BodyMeasurementLog) => void;
  onDeleteBodyMeasurement: (id: string) => void;
  onToggleWorkoutCalorieCredit?: (enabled: boolean) => void;
  onAddWorkout?: (entry: Omit<WorkoutLog, 'id'>, dateISO?: string) => void;
  onUpdateWorkout?: (updated: WorkoutLog, dateISO?: string) => void;
  onRemoveWorkout?: (id: string, dateISO?: string) => void;
  onOpenDay: (isoDate: string) => void;
  onFeedback: FeedbackCallback;
}

type NutrientMetric = 'kcal' | 'prot' | 'carb' | 'fat' | 'water';

const METRIC_META: Record<
  NutrientMetric,
  { label: string; unit: string; color: string; bg: string; badgeCls: string }
> = {
  kcal: {
    label: 'Calorias',
    unit: 'kcal',
    color: '#6350f2',
    bg: 'rgba(99, 80, 242, 0.78)',
    badgeCls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  },
  prot: {
    label: 'Proteínas',
    unit: 'g',
    color: '#f27c90',
    bg: 'rgba(242, 124, 144, 0.72)',
    badgeCls: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
  },
  carb: {
    label: 'Carboidratos',
    unit: 'g',
    color: '#eeb34b',
    bg: 'rgba(238, 179, 75, 0.72)',
    badgeCls: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  },
  fat: {
    label: 'Gorduras',
    unit: 'g',
    color: '#45cbb9',
    bg: 'rgba(69, 203, 185, 0.72)',
    badgeCls: 'bg-teal-500/15 text-teal-400 border-teal-500/35',
  },
  water: {
    label: 'Água',
    unit: 'ml',
    color: '#4cbce8',
    bg: 'rgba(76, 188, 232, 0.72)',
    badgeCls: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  },
};

function getRecentDatesISO(numDays: number, endDateISO: string = getTodayISO()): string[] {
  const result: string[] = [];
  for (let i = numDays - 1; i >= 0; i--) {
    result.push(getOffsetDateISO(endDateISO, -i));
  }
  return result;
}

function formatShortDateBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export const WeightTab: React.FC<WeightTabProps> = ({
  weightLogs,
  bodyMeasurements,
  days,
  todayISO: todayISOProp,
  targets,
  profile,
  supplements,
  achievements,
  heightCm,
  targetWeight,
  workoutCalorieCredit = false,
  cloudConnected = false,
  photosRefreshNonce = 0,
  focusSectionSignal,
  onSyncPhotoUpload,
  onSyncPhotoDelete,
  onUpdateTargetWeight,
  onAddWeightLog,
  onEditWeightLog,
  onDeleteWeightLog,
  onAddBodyMeasurement,
  onDeleteBodyMeasurement,
  onToggleWorkoutCalorieCredit,
  onAddWorkout,
  onUpdateWorkout,
  onRemoveWorkout,
  onOpenDay,
  onFeedback,
}) => {
  const activeTodayISO = todayISOProp || getTodayISO();
  const prevTodayRef = useRef(activeTodayISO);
  const [subView, setSubView] = useState<'charts' | 'photos' | 'monthly'>('charts');
  const [selectedMonth, setSelectedMonth] = useState(() => activeTodayISO.slice(0, 7));
  const [exportMode, setExportMode] = useState<ExportActionMode>('save_and_share');
  const [exportingMonthly, setExportingMonthly] = useState<'png' | null>(null);

  const summaryRef = useRef<HTMLDivElement>(null);
  const weightRef = useRef<HTMLDivElement>(null);
  const workoutsRef = useRef<HTMLDivElement>(null);
  const measurementsRef = useRef<HTMLDivElement>(null);
  const achievementsRef = useRef<HTMLDivElement>(null);

  const [date, setDate] = useState(activeTodayISO);
  const [weight, setWeight] = useState('');
  const [waistWeightInput, setWaistWeightInput] = useState('');
  const [waistWeightError, setWaistWeightError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [editingWeightIdx, setEditingWeightIdx] = useState<number | null>(null);
  const [editWeightDate, setEditWeightDate] = useState('');
  const [editWeightVal, setEditWeightVal] = useState('');
  const [editWeightNote, setEditWeightNote] = useState('');
  const [selectedMetric, setSelectedMetric] = useState<NutrientMetric>('kcal');
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetWeightInput, setTargetWeightInput] = useState(
    targetWeight ? String(targetWeight) : '',
  );

  // Treinos
  const [workoutModalOpen, setWorkoutModalOpen] = useState(false);
  const [workoutModalDateISO, setWorkoutModalDateISO] = useState(activeTodayISO);

  // Medidas corporais
  const [showMeasForm, setShowMeasForm] = useState(false);
  const [measDate, setMeasDate] = useState(activeTodayISO);
  const [waistCm, setWaistCm] = useState('');
  const [abdomenCm, setAbdomenCm] = useState('');
  const [hipCm, setHipCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [armCm, setArmCm] = useState('');
  const [thighCm, setThighCm] = useState('');
  const [measNote, setMeasNote] = useState('');

  useEffect(() => {
    const prevToday = prevTodayRef.current;
    if (prevToday === activeTodayISO) return;
    prevTodayRef.current = activeTodayISO;
    setDate((cur) => (cur === prevToday ? activeTodayISO : cur));
    setMeasDate((cur) => (cur === prevToday ? activeTodayISO : cur));
    setWorkoutModalDateISO((cur) => (cur === prevToday ? activeTodayISO : cur));
    setSelectedMonth((cur) =>
      cur === prevToday.slice(0, 7) ? activeTodayISO.slice(0, 7) : cur,
    );
  }, [activeTodayISO]);

  useEffect(() => {
    setTargetWeightInput(targetWeight ? String(targetWeight) : '');
  }, [targetWeight]);

  const scrollToSection = (section: EvolutionAnchorSection) => {
    const refMap: Record<EvolutionAnchorSection, React.RefObject<HTMLDivElement | null>> = {
      summary: summaryRef,
      weight: weightRef,
      workouts: workoutsRef,
      measurements: measurementsRef,
      achievements: achievementsRef,
    };
    const targetRef = refMap[section];
    setSubView('charts');
    window.setTimeout(() => {
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  useEffect(() => {
    if (!focusSectionSignal) return;
    scrollToSection(focusSectionSignal.section);
  }, [focusSectionSignal]);

  const monthlySummary = useMemo(
    () => computeMonthlySummary(selectedMonth, days, weightLogs, profile, supplements),
    [selectedMonth, days, weightLogs, profile, supplements],
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

  const nutritionCanvasRef = useRef<HTMLCanvasElement>(null);
  const nutritionChartRef = useRef<Chart | null>(null);

  const measCanvasRef = useRef<HTMLCanvasElement>(null);
  const measChartRef = useRef<Chart | null>(null);

  const dailySummaryList = useMemo(() => {
    const recentDates = getRecentDatesISO(periodDays, activeTodayISO);
    return recentDates.map((iso) => {
      const day = days[iso];
      const wheyExtras = getDayWheySupplementExtras(day, supplements);
      let kcal = wheyExtras.calories;
      let prot = wheyExtras.protein;
      let carb = 0;
      let fat = 0;
      const water = Math.round(Number(day?.water) || 0);
      if (day && Array.isArray(day.foods)) {
        for (const f of day.foods) {
          kcal += Number(f.calories) || 0;
          prot += Number(f.protein) || 0;
          carb += Number(f.carbs) || 0;
          fat += Number(f.fat) || 0;
        }
      }
      const safeKcal = Math.round(kcal);
      const status: DayCompletenessStatus = classifyDayCompleteness(
        safeKcal,
        targets.targetCalories,
      );
      return {
        date: iso,
        shortLabel: formatShortDateBR(iso),
        kcal: safeKcal,
        prot: Math.round(prot * 10) / 10,
        carb: Math.round(carb * 10) / 10,
        fat: Math.round(fat * 10) / 10,
        water,
        status,
        hasEntries: Boolean(day && (day.foods.length > 0 || water > 0 || wheyExtras.extraDoses > 0)),
      };
    });
  }, [days, periodDays, activeTodayISO, supplements, targets.targetCalories]);

  const weeklyComparison = useMemo(() => {
    const today = activeTodayISO;
    const prevEndISO = getOffsetDateISO(today, -7);
    const current = computeWeeklyWindowNutritionMetrics(
      days,
      today,
      supplements,
      targets.targetCalories,
    );
    const previous = computeWeeklyWindowNutritionMetrics(
      days,
      prevEndISO,
      supplements,
      targets.targetCalories,
    );
    return { current, previous };
  }, [days, activeTodayISO, supplements, targets.targetCalories]);

  const weeklySummary = useMemo(
    () =>
      computeWeeklySummary(
        days,
        weightLogs,
        activeTodayISO,
        supplements,
        targets.targetCalories,
      ),
    [days, weightLogs, activeTodayISO, supplements, targets.targetCalories],
  );

  const recentWorkouts = useMemo(() => {
    const list: Array<{ date: string; workout: WorkoutLog }> = [];
    Object.entries(days)
      .sort(([a], [b]) => b.localeCompare(a))
      .forEach(([iso, day]) => {
        if (!Array.isArray(day?.workouts) || day.workouts.length === 0) return;
        day.workouts.forEach((workout) => {
          list.push({ date: iso, workout });
        });
      });
    return list.slice(0, 20);
  }, [days]);

  const movingAvg7d = useMemo(() => compute7DayMovingAverage(weightLogs), [weightLogs]);
  const latestMovingAvg = movingAvg7d.length > 0 ? movingAvg7d[movingAvg7d.length - 1] : null;

  useEffect(() => {
    if (subView !== 'charts') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const datasets = [
      {
        label: 'Peso diário (kg)',
        data: weightLogs.map((l) => l.weight),
        borderColor: '#6350f2',
        backgroundColor: 'rgba(99, 80, 242, 0.18)',
        tension: 0.3,
        fill: true,
        pointRadius: 4,
      },
      {
        label: 'Média 7 dias (kg)',
        data: movingAvg7d,
        borderColor: '#f59e0b',
        backgroundColor: 'transparent',
        borderWidth: 2.5,
        borderDash: [4, 4],
        tension: 0.35,
        fill: false,
        pointRadius: 2.5,
      },
      ...(targetWeight
        ? [
            {
              label: `Meta (${targetWeight.toFixed(1)} kg)`,
              data: weightLogs.map(() => targetWeight),
              borderColor: '#38bdf8',
              backgroundColor: 'transparent',
              borderDash: [6, 6],
              tension: 0,
              fill: false,
              pointRadius: 0,
            },
          ]
        : []),
    ];

    chartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels: weightLogs.map((l) => formatDateBR(l.date)),
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: weightLogs.length > 0,
            labels: { color: '#e2e8f0', boxWidth: 16, font: { size: 12 } },
          },
        },
        scales: {
          x: {
            ticks: { color: '#cbd5e1', font: { size: 12 } },
            grid: { color: 'rgba(203, 213, 225, 0.12)' },
          },
          y: {
            ticks: { color: '#cbd5e1', font: { size: 12 } },
            grid: { color: 'rgba(203, 213, 225, 0.12)' },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [weightLogs, movingAvg7d, targetWeight, subView]);

  useEffect(() => {
    if (subView !== 'charts') return;
    const canvas = nutritionCanvasRef.current;
    if (!canvas) return;

    if (nutritionChartRef.current) {
      nutritionChartRef.current.destroy();
    }

    const meta = METRIC_META[selectedMetric];
    const barBackgrounds = dailySummaryList.map((d) =>
      d.status === 'complete'
        ? meta.bg
        : d.status === 'partial'
          ? 'rgba(245, 158, 11, 0.38)'
          : 'rgba(100, 116, 139, 0.22)',
    );
    const barBorders = dailySummaryList.map((d) =>
      d.status === 'complete'
        ? meta.color
        : d.status === 'partial'
          ? 'rgba(245, 158, 11, 0.8)'
          : 'rgba(100, 116, 139, 0.45)',
    );
    nutritionChartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: dailySummaryList.map((d) => d.shortLabel),
        datasets: [
          {
            label: `${meta.label} (${meta.unit})`,
            data: dailySummaryList.map((d) => d[selectedMetric]),
            backgroundColor: barBackgrounds,
            borderColor: barBorders,
            borderWidth: 1,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: '#cbd5e1', font: { size: 12 } },
            grid: { color: 'rgba(203, 213, 225, 0.12)' },
          },
          y: {
            beginAtZero: true,
            ticks: { color: '#cbd5e1', font: { size: 12 } },
            grid: { color: 'rgba(203, 213, 225, 0.12)' },
          },
        },
      },
    });

    return () => {
      if (nutritionChartRef.current) {
        nutritionChartRef.current.destroy();
        nutritionChartRef.current = null;
      }
    };
  }, [dailySummaryList, selectedMetric, subView]);

  const sortedMeasurements = useMemo(
    () => bodyMeasurements.slice().sort((a, b) => a.date.localeCompare(b.date)),
    [bodyMeasurements],
  );

  const existingWaistForSelectedDate = useMemo(() => {
    for (let i = sortedMeasurements.length - 1; i >= 0; i--) {
      const entry = sortedMeasurements[i];
      if (entry?.date === date && typeof entry.waistCm === 'number') {
        return Math.round(entry.waistCm * 10) / 10;
      }
    }
    return undefined;
  }, [sortedMeasurements, date]);

  useEffect(() => {
    setWaistWeightError(null);
    if (existingWaistForSelectedDate !== undefined) {
      setWaistWeightInput(existingWaistForSelectedDate.toFixed(1).replace('.', ','));
    } else {
      setWaistWeightInput('');
    }
  }, [date, existingWaistForSelectedDate]);

  const waistSeries = useMemo(
    () => sortedMeasurements.filter((m) => typeof m.waistCm === 'number'),
    [sortedMeasurements],
  );
  const firstWaist = waistSeries[0]?.waistCm ?? null;
  const latestWaist = waistSeries[waistSeries.length - 1]?.waistCm ?? null;
  const waistDelta =
    firstWaist !== null && latestWaist !== null && waistSeries.length >= 2
      ? Math.round((latestWaist - firstWaist) * 10) / 10
      : null;

  useEffect(() => {
    if (subView !== 'charts') return;
    const canvas = measCanvasRef.current;
    if (!canvas) return;

    if (measChartRef.current) {
      measChartRef.current.destroy();
    }

    if (sortedMeasurements.length === 0) return;

    measChartRef.current = new Chart(canvas, {
      type: 'line',
      data: {
        labels: sortedMeasurements.map((m) => formatDateBR(m.date)),
        datasets: [
          {
            label: 'Cintura (cm)',
            data: sortedMeasurements.map((m) => m.waistCm ?? null),
            borderColor: '#6350f2',
            backgroundColor: 'rgba(99, 80, 242, 0.2)',
            borderWidth: 3.5,
            tension: 0.3,
            spanGaps: true,
            fill: true,
            pointRadius: 5,
            pointHoverRadius: 7,
          },
          {
            label: 'Abdômen (cm)',
            data: sortedMeasurements.map((m) => m.abdomenCm ?? null),
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            borderWidth: 2,
            tension: 0.3,
            spanGaps: true,
            pointRadius: 4,
          },
          {
            label: 'Quadril (cm)',
            data: sortedMeasurements.map((m) => m.hipCm ?? null),
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.12)',
            borderWidth: 2,
            tension: 0.3,
            spanGaps: true,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#e2e8f0', boxWidth: 16, font: { size: 12 } },
          },
        },
        scales: {
          x: {
            ticks: { color: '#cbd5e1', font: { size: 12 } },
            grid: { color: 'rgba(203, 213, 225, 0.12)' },
          },
          y: {
            ticks: { color: '#cbd5e1', font: { size: 12 } },
            grid: { color: 'rgba(203, 213, 225, 0.12)' },
          },
        },
      },
    });

    return () => {
      if (measChartRef.current) {
        measChartRef.current.destroy();
        measChartRef.current = null;
      }
    };
  }, [sortedMeasurements, subView]);

  const latest = weightLogs[weightLogs.length - 1];
  const first = weightLogs[0];
  let deltaSummary = 'Registre novas pesagens para acompanhar a tendência';
  if (weightLogs.length >= 2 && first && latest) {
    const delta = Math.round((latest.weight - first.weight) * 10) / 10;
    const sign = delta > 0 ? '+' : '';
    deltaSummary = `Variação total no período: ${sign}${delta.toFixed(1)} kg`;
  }

  const metricTarget =
    selectedMetric === 'kcal'
      ? `${targets.targetCalories} kcal`
      : selectedMetric === 'prot'
        ? `${targets.proteinGrams}g`
        : selectedMetric === 'carb'
          ? `${targets.carbGrams}g`
          : selectedMetric === 'fat'
            ? `${targets.fatGrams}g`
            : `${targets.waterTarget} ml`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericWeight = Number(weight);
    if (!Number.isFinite(numericWeight) || numericWeight < 20 || numericWeight > 400) {
      onFeedback('Peso inválido', 'Informe um peso entre 20 e 400 kg.', 'error');
      return;
    }

    const trimmedWaist = waistWeightInput.trim();
    let parsedWaist: number | undefined;
    if (trimmedWaist !== '') {
      const normalizedWaistStr = trimmedWaist.replace(/\s+/g, '').replace(',', '.');
      const numericWaist = Number(normalizedWaistStr);
      if (
        !Number.isFinite(numericWaist) ||
        !/^\d+([.,]\d+)?$/.test(trimmedWaist) ||
        numericWaist < 40 ||
        numericWaist > 200
      ) {
        const msg = 'Informe uma cintura válida entre 40 e 200 cm (ou deixe em branco).';
        setWaistWeightError(msg);
        onFeedback('Cintura inválida', msg, 'info');
        return;
      }
      parsedWaist = Math.round(numericWaist * 10) / 10;
    }

    setWaistWeightError(null);
    onAddWeightLog(
      {
        date: date || getTodayISO(),
        weight: Math.round(numericWeight * 10) / 10,
        note: note.trim().slice(0, 160),
      },
      parsedWaist !== undefined ? { waistCm: parsedWaist } : undefined,
    );
    setWeight('');
    setNote('');
  };

  const handleSaveTargetWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(targetWeightInput);
    if (!Number.isFinite(numeric) || numeric < 25 || numeric > 350) return;
    onUpdateTargetWeight(Math.round(numeric * 10) / 10);
    setEditingTarget(false);
  };

  const currentWeightVal = latest?.weight;
  const startWeightVal = first?.weight;
  let targetProgressPct = 0;
  let targetDiffKg = 0;
  let targetStatusText = '';
  if (targetWeight && currentWeightVal !== undefined) {
    targetDiffKg = Math.round((currentWeightVal - targetWeight) * 10) / 10;
    const absDiff = Math.abs(targetDiffKg);
    if (absDiff <= 0.1) {
      targetProgressPct = 100;
      targetStatusText = 'Meta de peso atingida!';
    } else {
      targetStatusText =
        targetDiffKg > 0
          ? `Faltam ${absDiff.toFixed(1)} kg para perder`
          : `Faltam ${absDiff.toFixed(1)} kg para ganhar`;
      if (startWeightVal !== undefined && Math.abs(startWeightVal - targetWeight) >= 0.2) {
        const totalSpan = Math.abs(startWeightVal - targetWeight);
        const done =
          startWeightVal > targetWeight
            ? startWeightVal - currentWeightVal
            : currentWeightVal - startWeightVal;
        targetProgressPct = Math.max(0, Math.min(100, Math.round((done / totalSpan) * 100)));
      }
    }
  }

  const heightMeters = heightCm > 0 ? heightCm / 100 : 1.7;

  const handleExportMonthly = async (type: 'png' | 'txt') => {
    const hasSupplements = supplements.length > 0;
    if (type === 'txt') {
      await exportMonthlyReportTxt(
        monthlySummary,
        profile.name,
        targets,
        hasSupplements,
        onFeedback,
        exportMode,
      );
      return;
    }
    setExportingMonthly('png');
    try {
      if (document.fonts && typeof document.fonts.ready !== 'undefined') {
        await document.fonts.ready;
      }
      await exportMonthlyReportPng(
        monthlySummary,
        profile.name,
        targets,
        hasSupplements,
        onFeedback,
        exportMode,
      );
    } catch {
      onFeedback('Erro ao exportar', 'Não foi possível gerar o relatório mensal.', 'error');
    } finally {
      setExportingMonthly(null);
    }
  };

  const parseOptCm = (raw: string): number | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < 15 || n > 280) return undefined;
    return Math.round(n * 10) / 10;
  };

  const handleSubmitMeasurement = (e: React.FormEvent) => {
    e.preventDefault();
    const waistVal = parseOptCm(waistCm);
    const abdomenVal = parseOptCm(abdomenCm);
    const hipVal = parseOptCm(hipCm);
    const chestVal = parseOptCm(chestCm);
    const armVal = parseOptCm(armCm);
    const thighVal = parseOptCm(thighCm);

    if (
      waistVal === undefined &&
      abdomenVal === undefined &&
      hipVal === undefined &&
      chestVal === undefined &&
      armVal === undefined &&
      thighVal === undefined
    ) {
      onFeedback('Medida necessária', 'Informe pelo menos uma circunferência válida (15 a 280 cm).', 'error');
      return;
    }

    const entry: BodyMeasurementLog = {
      id: `meas_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: measDate || getTodayISO(),
      note: measNote.trim().slice(0, 160),
      ...(waistVal !== undefined ? { waistCm: waistVal } : {}),
      ...(abdomenVal !== undefined ? { abdomenCm: abdomenVal } : {}),
      ...(hipVal !== undefined ? { hipCm: hipVal } : {}),
      ...(chestVal !== undefined ? { chestCm: chestVal } : {}),
      ...(armVal !== undefined ? { armCm: armVal } : {}),
      ...(thighVal !== undefined ? { thighCm: thighVal } : {}),
    };

    onAddBodyMeasurement(entry);
    setWaistCm('');
    setAbdomenCm('');
    setHipCm('');
    setChestCm('');
    setArmCm('');
    setThighCm('');
    setMeasNote('');
    setShowMeasForm(false);
  };

  const latestWaistEntry = [...sortedMeasurements]
    .reverse()
    .find((m) => typeof m.waistCm === 'number');
  const rceValue =
    latestWaistEntry?.waistCm && heightCm > 0
      ? Math.round((latestWaistEntry.waistCm / heightCm) * 100) / 100
      : null;

  const rceStatus =
    rceValue === null
      ? null
      : rceValue < 0.5
        ? {
            label: 'Faixa Ideal (< 0,50)',
            desc: 'Cintura proporcional à estatura — menor risco cardiometabólico.',
            cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
          }
        : rceValue < 0.55
          ? {
              label: 'Atenção (0,50 – 0,54)',
              desc: 'Leve acúmulo abdominal. Foco em déficit moderado, proteína e passos diários.',
              cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
            }
          : {
              label: 'Elevado (≥ 0,55)',
              desc: 'Acompanhe a redução da cintura ao longo das semanas junto com sua meta calórica.',
              cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
            };

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const isManualMacros = Boolean(targets.isManualMacros || profile.manualTargetsEnabled);
  const showingTargetWeightSummary = Boolean(targetWeight && currentWeightVal !== undefined);
  const activeWorkoutDayWorkouts = days[workoutModalDateISO]?.workouts || [];

  return (
    <section className="space-y-6">
      {/* Seletor principal de sub-visão */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 rounded-2xl p-1.5 sm:p-2 border border-slate-800">
        <div className="grid grid-cols-3 gap-1 sm:gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubView('charts')}
            className={`px-1.5 sm:px-4 py-2 min-h-[44px] rounded-xl text-[11px] sm:text-xs font-extrabold transition leading-tight text-center ${
              subView === 'charts'
                ? 'bg-emerald-500 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            Evolução Geral
          </button>
          <button
            type="button"
            onClick={() => setSubView('photos')}
            className={`px-1.5 sm:px-4 py-2 min-h-[44px] rounded-xl text-[11px] sm:text-xs font-extrabold transition leading-tight text-center ${
              subView === 'photos'
                ? 'bg-emerald-500 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            Fotos Progresso
          </button>
          <button
            type="button"
            onClick={() => setSubView('monthly')}
            className={`px-1.5 sm:px-4 py-2 min-h-[44px] rounded-xl text-[11px] sm:text-xs font-extrabold transition leading-tight text-center ${
              subView === 'monthly'
                ? 'bg-emerald-500 text-white'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            Relatório Mensal
          </button>
        </div>
        <span className="text-xs text-slate-400 px-2 hidden lg:inline">
          {subView === 'charts'
            ? 'Resumo semanal, peso, treinos, medidas e conquistas em um só fluxo'
            : subView === 'photos'
              ? 'Galeria privada no aparelho e na nuvem para comparar Antes e Depois'
              : 'Resumo completo do mês pronto para salvar ou compartilhar'}
        </span>
      </div>

      {/* Chips de salto rápido para seções quando em Evolução Geral */}
      {subView === 'charts' && (
        <nav
          aria-label="Atalhos das seções de evolução"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          {(
            [
              { id: 'summary', label: 'Resumo' },
              { id: 'weight', label: 'Peso' },
              { id: 'workouts', label: 'Treinos' },
              { id: 'measurements', label: 'Medidas' },
              { id: 'achievements', label: 'Conquistas' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => scrollToSection(chip.id)}
              className="px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs font-bold text-slate-200 transition whitespace-nowrap shrink-0"
            >
              {chip.label}
            </button>
          ))}
        </nav>
      )}

      {subView === 'photos' ? (
        <ProgressPhotosPanel
          currentWeightKg={latest?.weight ?? profile.weight}
          cloudConnected={cloudConnected}
          photosRefreshNonce={photosRefreshNonce}
          onSyncPhotoUpload={onSyncPhotoUpload}
          onSyncPhotoDelete={onSyncPhotoDelete}
          onFeedback={onFeedback}
        />
      ) : subView === 'monthly' ? (
        <div className="space-y-6 min-w-0">
          <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-base font-extrabold text-white">Relatório Mensal de Evolução</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Consolidado real de peso, calorias, proteína e hidratação em {monthlySummary.monthLabel}.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1">
                <button
                  type="button"
                  aria-label="Mês anterior"
                  onClick={() => setSelectedMonth((m) => getOffsetMonthKey(m, -1))}
                  className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-extrabold text-white px-2 whitespace-nowrap tabular-nums">
                  {monthlySummary.monthLabel}
                </span>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() => setSelectedMonth((m) => getOffsetMonthKey(m, 1))}
                  className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] font-semibold text-slate-400 block">Dias Ativos</span>
                <span className="text-xl sm:text-2xl font-black text-emerald-400 tabular-nums mt-1 block">
                  {monthlySummary.activeDays}/{monthlySummary.totalDaysInMonth}
                </span>
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] font-semibold text-slate-400 block">Peso no Mês</span>
                <span className="text-xl sm:text-2xl font-black text-sky-400 tabular-nums mt-1 block">
                  {monthlySummary.weightDelta !== null
                    ? `${monthlySummary.weightDelta > 0 ? '+' : ''}${monthlySummary.weightDelta.toFixed(1)} kg`
                    : monthlySummary.endWeight !== null
                      ? `${monthlySummary.endWeight.toFixed(1)} kg`
                      : '--'}
                </span>
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] font-semibold text-slate-400 block">Dias Perfeitos (3/3)</span>
                <span className="text-xl sm:text-2xl font-black text-amber-300 tabular-nums mt-1 block">
                  {monthlySummary.perfectDays}
                </span>
              </div>
              <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4">
                <span className="text-[11px] font-semibold text-slate-400 block">Pesagens</span>
                <span className="text-xl sm:text-2xl font-black text-white tabular-nums mt-1 block">
                  {monthlySummary.weightCount}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-emerald-950/35 border border-emerald-500/30 rounded-2xl p-4">
                <span className="text-xs font-bold text-emerald-400 block">Calorias Médias</span>
                <span className="text-2xl font-black text-white tabular-nums block mt-1">
                  {monthlySummary.foodLoggedDays > 0 ? `${monthlySummary.avgCalories} kcal` : '--'}
                </span>
                <span className="text-xs text-slate-300 tabular-nums">
                  Meta: {targets.targetCalories} kcal · {monthlySummary.caloriesHitDays} dias na faixa
                </span>
              </div>

              <div className="bg-fuchsia-950/25 border border-fuchsia-500/25 rounded-2xl p-4">
                <span className="text-xs font-bold text-fuchsia-300 block">Proteína Média</span>
                <span className="text-2xl font-black text-white tabular-nums block mt-1">
                  {monthlySummary.foodLoggedDays > 0 ? `${monthlySummary.avgProtein} g` : '--'}
                </span>
                <span className="text-xs text-slate-300 tabular-nums">
                  Meta: {targets.proteinGrams}g · {monthlySummary.proteinHitDays} dias batida
                </span>
              </div>

              <div className="bg-amber-950/25 border border-amber-500/25 rounded-2xl p-4">
                <span className="text-xs font-bold text-amber-400 block">Carbo & Gordura Médios</span>
                <span className="text-2xl font-black text-white tabular-nums block mt-1">
                  {monthlySummary.foodLoggedDays > 0
                    ? `${monthlySummary.avgCarbs}g / ${monthlySummary.avgFat}g`
                    : '--'}
                </span>
                <span className="text-xs text-slate-300 tabular-nums">
                  Metas: {targets.carbGrams}g C · {targets.fatGrams}g G
                </span>
              </div>

              <div className="bg-sky-950/35 border border-sky-500/30 rounded-2xl p-4">
                <span className="text-xs font-bold text-sky-400 block">Água Média</span>
                <span className="text-2xl font-black text-white tabular-nums block mt-1">
                  {monthlySummary.waterLoggedDays > 0 ? `${monthlySummary.avgWater} ml` : '--'}
                </span>
                <span className="text-xs text-slate-300 tabular-nums">
                  Meta: {targets.waterTarget} ml · {monthlySummary.waterHitDays} dias 100%
                </span>
              </div>
            </div>

            {monthlySummary.startWeight !== null && monthlySummary.endWeight !== null && (
              <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-bold text-slate-200">
                  Peso no início do mês: <strong className="text-white">{monthlySummary.startWeight.toFixed(1)} kg</strong>
                </span>
                <span className="font-bold text-slate-200">
                  Última pesagem do mês: <strong className="text-emerald-400">{monthlySummary.endWeight.toFixed(1)} kg</strong>
                </span>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-emerald-400" /> Exportar Relatório Mensal:
                </span>
                <div className="flex flex-wrap rounded-xl bg-slate-950 p-1 border border-slate-800 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setExportMode('save_and_share')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      exportMode === 'save_and_share'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" /> Salvar e Compartilhar
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportMode('save_only')}
                    className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-2 min-h-[40px] rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      exportMode === 'save_only'
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" /> Só Salvar
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingMonthly !== null}
                  onClick={() => handleExportMonthly('png')}
                  className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-extrabold px-4 py-2.5 min-h-[44px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ImageIcon className="w-4 h-4" /> {exportingMonthly === 'png' ? 'Gerando PNG...' : 'Baixar Foto (PNG)'}
                </button>
                <button
                  type="button"
                  disabled={exportingMonthly !== null}
                  onClick={() => handleExportMonthly('txt')}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold px-4 py-2.5 min-h-[44px] rounded-xl transition flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileCode className="w-4 h-4" /> .TXT
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* SEÇÃO 1: RESUMO & CONSUMO */}
          <div ref={summaryRef} id="sec-resumo" className="scroll-mt-20 space-y-6 min-w-0">
            {/* Resumo Automático da Semana (7 dias) */}
            <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-emerald-500/25 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                    <Activity className="w-5 h-5 text-emerald-400" />
                    <span>Resumo Automático da Semana</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    De {formatDateBR(weeklySummary.startDateISO)} a {formatDateBR(weeklySummary.endDateISO)} · {weeklySummary.activeDaysCount}/7 dias com registro
                  </p>
                </div>
                <span className="text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 px-3 py-1 rounded-xl">
                  Atualização automática
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span className="font-semibold">Peso médio (7d)</span>
                    <Scale className="w-4 h-4 text-emerald-400 shrink-0" />
                  </div>
                  <p className="text-xl font-black text-white tabular-nums">
                    {weeklySummary.avgWeight !== null ? `${weeklySummary.avgWeight.toFixed(1)} kg` : '--'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    {weeklySummary.weightLogsCount === 0
                      ? 'Sem pesagem na semana'
                      : `${weeklySummary.weightLogsCount} ${weeklySummary.weightLogsCount === 1 ? 'pesagem' : 'pesagens'}`}
                  </p>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span className="font-semibold">Proteína média/dia</span>
                    <Flame className="w-4 h-4 text-fuchsia-300 shrink-0" />
                  </div>
                  {weeklySummary.avgProtein !== null ? (
                    <p className="text-xl font-black text-fuchsia-300 tabular-nums">
                      {weeklySummary.avgProtein} g
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-slate-300 leading-snug py-0.5">
                      Sem dias completos nesta semana
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    Meta: {targets.proteinGrams}g · {weeklySummary.completeDaysCount}/7 completos
                  </p>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span className="font-semibold">Treinos feitos</span>
                    <Dumbbell className="w-4 h-4 text-amber-400 shrink-0" />
                  </div>
                  <p className="text-xl font-black text-amber-300 tabular-nums">
                    {weeklySummary.workoutsCount}
                  </p>
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    {weeklySummary.workoutsCount > 0
                      ? `${weeklySummary.totalWorkoutMin} min · -${weeklySummary.totalWorkoutKcal} kcal`
                      : 'Nenhum treino na semana'}
                  </p>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                    <span className="font-semibold">Água média/dia</span>
                    <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
                  </div>
                  {weeklySummary.avgWater !== null ? (
                    <p className="text-xl font-black text-sky-400 tabular-nums">
                      {weeklySummary.avgWater} ml
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-slate-300 leading-snug py-0.5">
                      Sem dias completos nesta semana
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    Meta: {targets.waterTarget} ml · {weeklySummary.completeDaysCount}/7 completos
                  </p>
                </div>
              </div>

              <div className="pt-1 space-y-1">
                <p
                  data-testid="weekly-breakdown-text"
                  className="text-xs font-semibold text-slate-300 tabular-nums"
                >
                  {formatWeeklyBreakdownText(
                    weeklySummary.completeDaysCount,
                    weeklySummary.partialDaysCount,
                    weeklySummary.emptyDaysCount,
                  )}
                </p>
                <p
                  data-testid="weekly-criterion-note"
                  className="text-[11px] text-slate-400 leading-snug"
                >
                  Dia completo: pelo menos metade da meta de kcal registrada; dias parciais ficam fora da média para não distorcer.
                </p>
              </div>
            </div>

            {/* Comparativo Semanal: Esta semana vs Semana passada */}
            <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white">Esta Semana vs Semana Passada</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Média calculada somente sobre os dias completos (pelo menos 50% da meta de kcal).
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-400 tabular-nums">
                  Últimos 7 dias vs 7 dias anteriores
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    title: 'Calorias (média/dia)',
                    cur: weeklyComparison.current.avgCalories,
                    prev: weeklyComparison.previous.avgCalories,
                    unit: 'kcal',
                    accentCls: 'text-emerald-400',
                    borderCls: 'border-emerald-500/25',
                  },
                  {
                    title: 'Proteínas (média/dia)',
                    cur: weeklyComparison.current.avgProtein,
                    prev: weeklyComparison.previous.avgProtein,
                    unit: 'g',
                    accentCls: 'text-fuchsia-300',
                    borderCls: 'border-fuchsia-500/25',
                  },
                  {
                    title: 'Água (média/dia)',
                    cur: weeklyComparison.current.avgWater,
                    prev: weeklyComparison.previous.avgWater,
                    unit: 'ml',
                    accentCls: 'text-sky-400',
                    borderCls: 'border-sky-500/25',
                  },
                ].map((card) => {
                  const hasBoth = card.cur !== null && card.prev !== null;
                  const delta = hasBoth ? Math.round(((card.cur as number) - (card.prev as number)) * 10) / 10 : null;
                  const curSummaryLine = formatWeeklyBreakdownText(
                    weeklyComparison.current.completeDaysCount,
                    weeklyComparison.current.partialDaysCount,
                    weeklyComparison.current.emptyDaysCount,
                  );
                  const prevComplete = weeklyComparison.previous.completeDaysCount;
                  const prevPartial = weeklyComparison.previous.partialDaysCount;
                  return (
                    <div
                      key={card.title}
                      className={`bg-slate-950/70 border rounded-2xl p-4 space-y-2 ${card.borderCls}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-300">{card.title}</span>
                        {delta !== null && (
                          <span
                            className={`inline-flex items-center gap-0.5 text-xs font-bold tabular-nums ${
                              delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          >
                            {delta > 0 ? (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            ) : delta < 0 ? (
                              <ArrowDownRight className="w-3.5 h-3.5" />
                            ) : (
                              <Minus className="w-3.5 h-3.5" />
                            )}
                            {delta > 0 ? `+${delta}` : `${delta}`} {card.unit}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-3">
                        <div className="min-w-0">
                          {card.cur !== null ? (
                            <span className={`text-xl font-extrabold tabular-nums ${card.accentCls}`}>
                              {card.cur} {card.unit}
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-slate-300 block leading-snug">
                              Sem dias completos nesta semana
                            </span>
                          )}
                          <span className="block text-[11px] text-slate-400 tabular-nums mt-0.5 leading-snug">
                            {curSummaryLine}
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-sm font-bold text-slate-300 tabular-nums">
                            {card.prev !== null ? `${card.prev} ${card.unit}` : 'Sem completos'}
                          </span>
                          <span className="block text-[11px] text-slate-400 tabular-nums mt-0.5">
                            Anterior: {prevComplete} {prevComplete === 1 ? 'completo' : 'completos'}
                            {prevPartial > 0 ? ` · ${prevPartial} ${prevPartial === 1 ? 'parcial' : 'parciais'}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Consumo diário ao longo dos dias */}
            <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <CalendarDays className="w-5 h-5 text-emerald-400" />
                    <span>Consumo ao Longo dos Dias</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    Meta diária de {METRIC_META[selectedMetric].label.toLowerCase()}: {metricTarget}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {([7, 14, 30] as const).map((daysCount) => (
                    <button
                      key={daysCount}
                      type="button"
                      onClick={() => setPeriodDays(daysCount)}
                      className={`text-xs font-bold px-3 py-2 min-h-[44px] rounded-xl border transition tabular-nums ${
                        periodDays === daysCount
                          ? 'bg-slate-800 text-white border-slate-600'
                          : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {daysCount}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(METRIC_META) as NutrientMetric[]).map((key) => {
                  const m = METRIC_META[key];
                  const active = selectedMetric === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedMetric(key)}
                      className={`text-xs font-bold py-2.5 px-2.5 min-h-[44px] rounded-xl border transition ${
                        active
                          ? m.badgeCls
                          : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {m.label} ({m.unit})
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="chart-status-legend"
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border"
                    style={{
                      backgroundColor: METRIC_META[selectedMetric].bg,
                      borderColor: METRIC_META[selectedMetric].color,
                    }}
                    aria-hidden="true"
                  />
                  <span>Completo (≥ 50% kcal)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.38)',
                      borderColor: 'rgba(245, 158, 11, 0.8)',
                    }}
                    aria-hidden="true"
                  />
                  <span>Parcial (fora da média)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border"
                    style={{
                      backgroundColor: 'rgba(100, 116, 139, 0.22)',
                      borderColor: 'rgba(100, 116, 139, 0.45)',
                    }}
                    aria-hidden="true"
                  />
                  <span>Sem registro</span>
                </span>
              </div>

              <div className="h-56 w-full">
                <canvas ref={nutritionCanvasRef} />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Resumo Diário ({periodDays} dias)
                  </h3>
                  <span className="text-xs text-slate-400">
                    Toque em um dia para abrir na aba Hoje
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 max-h-60 overflow-y-auto pr-1">
                  {dailySummaryList
                    .slice()
                    .reverse()
                    .map((day) => {
                      const statusLabel =
                        day.status === 'complete'
                          ? 'completo'
                          : day.status === 'partial'
                            ? 'parcial'
                            : 'sem registro';
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => onOpenDay(day.date)}
                          aria-label={`Abrir ${day.shortLabel}: ${day.kcal} kcal (${statusLabel})`}
                          className={`rounded-xl p-2.5 min-h-[68px] border text-left transition hover:border-emerald-500/50 hover:bg-slate-900 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            day.status === 'complete'
                              ? 'bg-slate-950/90 border-slate-700/80'
                              : day.status === 'partial'
                                ? 'bg-slate-950/75 border-amber-500/30'
                                : 'bg-slate-950/35 border-slate-800/50 opacity-80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-slate-300 tabular-nums">
                              {day.shortLabel}
                            </span>
                            <span
                              className={`text-xs font-extrabold tabular-nums ${
                                day.status === 'complete'
                                  ? 'text-emerald-400'
                                  : day.status === 'partial'
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                              }`}
                            >
                              {day.kcal} kcal
                            </span>
                          </div>
                          {day.status === 'partial' && (
                            <span
                              data-testid="day-partial-badge"
                              className="inline-block mt-1 text-[10px] font-semibold bg-amber-500/12 text-amber-300 border border-amber-500/25 px-1.5 py-0.5 rounded"
                            >
                              parcial
                            </span>
                          )}
                          <p className="text-[11px] text-slate-400 mt-1 tabular-nums leading-tight">
                            P:{day.prot}g · C:{day.carb}g · G:{day.fat}g
                          </p>
                          <p className="text-[11px] text-sky-400/90 mt-0.5 tabular-nums leading-tight">
                            Água: {day.water} ml
                          </p>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>

          {/* SEÇÃO 2: PESO */}
          <div ref={weightRef} id="sec-peso" className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            <div className="lg:col-span-4 bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 min-w-0">
              <h2 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-400" />
                <span>Registrar Peso</span>
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                {isManualMacros
                  ? 'Registre seu peso para acompanhar a evolução; suas metas manuais continuam valendo.'
                  : 'Acompanhe sua evolução e atualize suas metas automaticamente.'}
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Data da Pesagem</label>
                  <ThemedDatePicker
                    title="Data da Pesagem"
                    ariaLabel="Data da Pesagem"
                    value={date}
                    onChange={setDate}
                    markedDates={new Set(weightLogs.map((l) => l.date))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Peso Atual (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={25}
                    max={350}
                    required
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder="Ex: 74.5"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="weighin-waist-input"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Cintura (cm) — opcional
                  </label>
                  <input
                    id="weighin-waist-input"
                    type="text"
                    inputMode="decimal"
                    value={waistWeightInput}
                    onChange={(e) => {
                      setWaistWeightInput(e.target.value);
                      if (waistWeightError) setWaistWeightError(null);
                    }}
                    placeholder="Ex: 86,5"
                    className={`w-full bg-slate-950 border rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 tabular-nums focus:ring-2 outline-none ${
                      waistWeightError
                        ? 'border-amber-500/60 focus:ring-amber-500'
                        : 'border-slate-800 focus:ring-emerald-500'
                    }`}
                  />
                  <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {waistWeightError ? (
                      <span className="text-amber-300 font-medium">{waistWeightError}</span>
                    ) : (
                      'Se mediu em jejum, registre junto; pode deixar em branco.'
                    )}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Observação (opcional)</label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ex: Em jejum pela manhã"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Salvar Peso
                </button>
              </form>

              {!isManualMacros && (() => {
                const typedWeight = Number(weight);
                const hasValidDraft =
                  Boolean(weight.trim()) &&
                  Number.isFinite(typedWeight) &&
                  typedWeight >= 25 &&
                  typedWeight <= 350;

                if (hasValidDraft) {
                  const simTargets = calculateNutritionTargets({ ...profile, weight: typedWeight });
                  const dKcal = simTargets.targetCalories - targets.targetCalories;
                  const dProt = simTargets.proteinGrams - targets.proteinGrams;
                  const dWater = simTargets.recommendedWater - targets.waterTarget;
                  const fmt = (n: number, u: string) => (n > 0 ? `+${n} ${u}` : n < 0 ? `${n} ${u}` : `0 ${u}`);
                  return (
                    <div className="mt-4 bg-slate-950/80 border border-emerald-500/30 rounded-2xl p-3.5 space-y-1.5">
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5" /> Prévia do ajuste no metabolismo
                      </span>
                      <p className="text-xs text-slate-300 tabular-nums leading-relaxed">
                        Com {typedWeight.toFixed(1)} kg sua meta irá para{' '}
                        <strong className="text-white">{simTargets.targetCalories} kcal</strong> ({fmt(dKcal, 'kcal')}),{' '}
                        <strong className="text-rose-300">{simTargets.proteinGrams}g prot</strong> ({fmt(dProt, 'g')}) e{' '}
                        <strong className="text-sky-300">{simTargets.recommendedWater} ml</strong> água ({fmt(dWater, 'ml')}).
                      </p>
                    </div>
                  );
                }

                if (weightLogs.length >= 2) {
                  const prevLog = weightLogs[weightLogs.length - 2];
                  const lastLog = weightLogs[weightLogs.length - 1];
                  const prevTargets = calculateNutritionTargets({ ...profile, weight: prevLog.weight });
                  const lastTargets = calculateNutritionTargets({ ...profile, weight: lastLog.weight });
                  const wDiff = Math.round((lastLog.weight - prevLog.weight) * 10) / 10;
                  const kDiff = lastTargets.targetCalories - prevTargets.targetCalories;
                  const pDiff = lastTargets.proteinGrams - prevTargets.proteinGrams;
                  const watDiff = lastTargets.recommendedWater - prevTargets.recommendedWater;
                  if (kDiff === 0 && pDiff === 0 && watDiff === 0) {
                    return null;
                  }
                  const fmt = (n: number, u: string) => (n > 0 ? `+${n} ${u}` : `${n} ${u}`);
                  return (
                    <div className="mt-4 bg-slate-950/75 border border-slate-800 rounded-2xl p-3.5 space-y-1">
                      <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5 text-amber-400" /> Impacto da última pesagem
                      </span>
                      <p className="text-xs text-slate-400 tabular-nums leading-relaxed">
                        De {prevLog.weight.toFixed(1)} para {lastLog.weight.toFixed(1)} kg ({fmt(wDiff, 'kg')}):{' '}
                        <span className="text-slate-200 font-semibold">
                          {fmt(kDiff, 'kcal/dia')} · {fmt(pDiff, 'g prot')} · {fmt(watDiff, 'ml água')}
                        </span>
                      </p>
                    </div>
                  );
                }
                return null;
              })()}
            </div>

            <div className="lg:col-span-8 space-y-5 sm:space-y-6 min-w-0">
              {/* Meta de Peso Desejado */}
              <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="bg-sky-500/15 text-sky-400 p-2.5 rounded-xl">
                      <Target className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Meta de Peso Desejado</h3>
                      <p className="text-xs text-slate-400">
                        {targetWeight
                          ? `Alvo definido: ${targetWeight.toFixed(1)} kg · linha azul tracejada no gráfico`
                          : 'Defina um peso alvo em kg para acompanhar quanto falta.'}
                      </p>
                    </div>
                  </div>

                  {!editingTarget && (
                    <div className="flex items-center gap-2">
                      {targetWeight && (
                        <button
                          type="button"
                          onClick={() => onUpdateTargetWeight(undefined)}
                          className="text-xs text-slate-400 hover:text-rose-400 px-3 py-2 min-h-[44px] rounded-xl transition"
                        >
                          Remover
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingTarget(true)}
                        className="text-xs font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 px-3.5 py-2 min-h-[44px] rounded-xl transition"
                      >
                        {targetWeight ? 'Alterar Meta' : 'Definir Meta'}
                      </button>
                    </div>
                  )}
                </div>

                {editingTarget ? (
                  <form onSubmit={handleSaveTargetWeight} className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="number"
                      step="0.1"
                      min={25}
                      max={350}
                      required
                      value={targetWeightInput}
                      onChange={(e) => setTargetWeightInput(e.target.value)}
                      placeholder="Peso desejado (ex: 72.0)"
                      className="flex-1 min-w-[180px] bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <button
                      type="submit"
                      className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition"
                    >
                      Salvar Meta
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetWeightInput(targetWeight ? String(targetWeight) : '');
                        setEditingTarget(false);
                      }}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold px-3.5 py-2.5 min-h-[44px] rounded-xl transition"
                    >
                      Cancelar
                    </button>
                  </form>
                ) : showingTargetWeightSummary && currentWeightVal !== undefined && targetWeight ? (
                  <div className="space-y-2.5 bg-slate-950/70 border border-slate-800 rounded-2xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-white tabular-nums">
                        Atual: {currentWeightVal.toFixed(1)} kg → Meta: {targetWeight.toFixed(1)} kg
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          Math.abs(targetDiffKg) <= 0.1 ? 'text-emerald-400' : 'text-sky-300'
                        }`}
                      >
                        {targetStatusText}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{ width: `${targetProgressPct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                      <span>Início: {startWeightVal ? `${startWeightVal.toFixed(1)} kg` : '--'}</span>
                      <span>Progresso: {targetProgressPct}%</span>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-base font-bold text-white">Gráfico de Peso & Média 7 Dias (kg)</h3>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">{deltaSummary}</p>
                  </div>
                  <span className="text-xs font-bold text-amber-300 tabular-nums">
                    {showingTargetWeightSummary
                      ? latestMovingAvg !== null
                        ? `Média 7d: ${latestMovingAvg.toFixed(1)} kg`
                        : ''
                      : latest
                        ? `Atual: ${latest.weight.toFixed(1)} kg`
                        : 'Atual: -- kg'}
                  </span>
                </div>
                <div className="h-64 w-full">
                  <canvas ref={canvasRef} />
                </div>
              </div>

              <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 min-w-0">
                <h3 className="text-base font-bold text-white mb-4">Histórico de Pesagens</h3>
                {weightLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhuma pesagem registrada ainda.</p>
                ) : (
                  <div className="divide-y divide-slate-800">
                    {weightLogs
                      .slice()
                      .reverse()
                      .map((item, revIdx) => {
                        const realIdx = weightLogs.length - 1 - revIdx;
                        const entryWeight = Number(item.weight) || 0;
                        const bmiVal = entryWeight > 0 ? entryWeight / (heightMeters * heightMeters) : 0;
                        const bmiInfo = getBmiClassification(bmiVal);
                        const isEditingRow = editingWeightIdx === realIdx;

                        if (isEditingRow) {
                          return (
                            <form
                              key={`edit-${realIdx}`}
                              onSubmit={(e) => {
                                e.preventDefault();
                                const numW = Number(editWeightVal);
                                if (!Number.isFinite(numW) || numW < 20 || numW > 400) {
                                  onFeedback('Peso inválido', 'Informe um peso entre 20 e 400 kg.', 'error');
                                  return;
                                }
                                onEditWeightLog(realIdx, {
                                  date: editWeightDate || item.date,
                                  weight: Math.round(numW * 10) / 10,
                                  note: editWeightNote.trim().slice(0, 160),
                                });
                                setEditingWeightIdx(null);
                              }}
                              className="py-3 space-y-2.5 bg-slate-950/60 px-3 rounded-2xl my-1 border border-emerald-500/40"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-xs font-bold text-slate-400 mb-1">
                                    Data
                                  </label>
                                  <ThemedDatePicker
                                    title="Editar Data da Pesagem"
                                    ariaLabel="Editar Data da Pesagem"
                                    value={editWeightDate}
                                    onChange={setEditWeightDate}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-bold text-slate-400 mb-1">
                                    Peso (kg)
                                  </label>
                                  <input
                                    type="number"
                                    step="0.1"
                                    min={20}
                                    max={400}
                                    required
                                    value={editWeightVal}
                                    onChange={(e) => setEditWeightVal(e.target.value)}
                                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[44px] text-sm font-bold text-white tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-bold text-slate-400 mb-1">
                                    Observação
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={160}
                                    value={editWeightNote}
                                    onChange={(e) => setEditWeightNote(e.target.value)}
                                    placeholder="Opcional"
                                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 min-h-[44px] text-sm text-white outline-none focus:ring-2 focus:ring-emerald-500"
                                  />
                                </div>
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingWeightIdx(null)}
                                  className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                                >
                                  <X className="w-3.5 h-3.5" /> Cancelar
                                </button>
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-600 text-white transition"
                                >
                                  <Check className="w-3.5 h-3.5" /> Salvar
                                </button>
                              </div>
                            </form>
                          );
                        }

                        return (
                          <div key={`${item.date}-${realIdx}`} className="py-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-white tabular-nums">
                                  {entryWeight.toFixed(1)} kg
                                </p>
                                <span className="text-xs text-slate-400 tabular-nums">
                                  {formatDateBR(item.date)}
                                </span>
                                {bmiVal > 0 && (
                                  <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${bmiInfo.cls}`}
                                  >
                                    IMC {bmiVal.toFixed(1)} · {bmiInfo.label}
                                  </span>
                                )}
                              </div>
                              {item.note && <p className="text-xs text-slate-400 mt-0.5">{item.note}</p>}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingWeightIdx(realIdx);
                                  setEditWeightDate(item.date);
                                  setEditWeightVal(String(item.weight));
                                  setEditWeightNote(item.note || '');
                                }}
                                aria-label={`Editar pesagem de ${formatDateBR(item.date)}`}
                                className="text-slate-400 hover:text-sky-400 transition min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingWeightIdx === realIdx) setEditingWeightIdx(null);
                                  onDeleteWeightLog(realIdx);
                                }}
                                aria-label={`Excluir pesagem de ${formatDateBR(item.date)}`}
                                className="text-slate-400 hover:text-rose-400 transition min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* SEÇÃO 3: TREINOS */}
          <div ref={workoutsRef} id="sec-treinos" className="scroll-mt-20 bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="bg-amber-500/15 text-amber-400 p-2.5 rounded-xl">
                  <Dumbbell className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-white">Treinos & Atividade</h2>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {weeklySummary.workoutsCount > 0
                      ? `Últimos 7 dias: ${weeklySummary.workoutsCount} ${weeklySummary.workoutsCount === 1 ? 'treino' : 'treinos'} · ${weeklySummary.totalWorkoutMin} min · -${weeklySummary.totalWorkoutKcal} kcal`
                      : 'Registre seus treinos e gerencie o crédito de calorias no dia.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWorkoutModalDateISO(activeTodayISO);
                  setWorkoutModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4" /> Registrar treino
              </button>
            </div>

            {recentWorkouts.length === 0 ? (
              <div className="bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-xs text-slate-400">
                  Nenhum treino registrado ainda. Toque em Registrar treino para somar minutos e gasto calórico.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800 bg-slate-950/50 border border-slate-800 rounded-2xl px-4">
                {recentWorkouts.map(({ date: wkDate, workout }) => (
                  <div key={`${wkDate}-${workout.id}`} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{workout.name}</span>
                        <span className="text-xs font-semibold text-emerald-400 tabular-nums">
                          {formatDateBR(wkDate)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {workout.durationMin} min · <strong className="text-sky-300">-{workout.caloriesBurned} kcal</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setWorkoutModalDateISO(wkDate);
                          setWorkoutModalOpen(true);
                        }}
                        aria-label={`Editar treino ${workout.name} de ${formatDateBR(wkDate)}`}
                        className="text-slate-400 hover:text-sky-400 transition min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveWorkout?.(workout.id, wkDate)}
                        aria-label={`Excluir treino ${workout.name} de ${formatDateBR(wkDate)}`}
                        className="text-slate-400 hover:text-rose-400 transition min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SEÇÃO 4: MEDIDAS CORPORAIS */}
          <div ref={measurementsRef} id="sec-medidas" className="scroll-mt-20 space-y-4">
            {sortedMeasurements.length === 0 && !showMeasForm ? (
              <div className="bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="bg-emerald-500/15 text-emerald-400 p-2.5 rounded-xl shrink-0">
                    <Ruler className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-white">Medidas Corporais</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Nenhuma medida corporal registrada ainda. Acompanhe cintura, abdômen e quadril ao longo das semanas.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMeasForm(true)}
                  className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs px-4 py-2.5 min-h-[44px] rounded-xl transition whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" /> Registrar medidas
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {(showMeasForm || sortedMeasurements.length === 0) && (
                  <div className="lg:col-span-5 bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-800">
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div>
                        <h2 className="text-base font-bold text-white flex items-center gap-2">
                          <Ruler className="w-5 h-5 text-emerald-400" />
                          <span>Registrar Medidas (cm)</span>
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Preencha apenas as regiões que desejar acompanhar.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowMeasForm(false)}
                        aria-label="Fechar formulário de medidas"
                        className="text-slate-400 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={handleSubmitMeasurement} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Data da Medição</label>
                        <ThemedDatePicker
                          title="Data da Medição"
                          ariaLabel="Data da Medição"
                          value={measDate}
                          onChange={setMeasDate}
                          markedDates={new Set(bodyMeasurements.map((m) => m.date))}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Cintura (cm)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={15}
                            max={280}
                            value={waistCm}
                            onChange={(e) => setWaistCm(e.target.value)}
                            placeholder="Ex: 82.0"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Abdômen (cm)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={15}
                            max={280}
                            value={abdomenCm}
                            onChange={(e) => setAbdomenCm(e.target.value)}
                            placeholder="Ex: 86.5"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Quadril (cm)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={15}
                            max={280}
                            value={hipCm}
                            onChange={(e) => setHipCm(e.target.value)}
                            placeholder="Ex: 98.0"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Tórax (cm)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={15}
                            max={280}
                            value={chestCm}
                            onChange={(e) => setChestCm(e.target.value)}
                            placeholder="Ex: 101.0"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Braço (cm)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={15}
                            max={280}
                            value={armCm}
                            onChange={(e) => setArmCm(e.target.value)}
                            placeholder="Ex: 34.5"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Coxa (cm)</label>
                          <input
                            type="number"
                            step="0.1"
                            min={15}
                            max={280}
                            value={thighCm}
                            onChange={(e) => setThighCm(e.target.value)}
                            placeholder="Ex: 56.0"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 min-h-[44px] text-sm text-white tabular-nums focus:ring-2 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Observação (opcional)</label>
                        <input
                          type="text"
                          maxLength={160}
                          value={measNote}
                          onChange={(e) => setMeasNote(e.target.value)}
                          placeholder="Ex: Avaliação quinzenal"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm py-3 min-h-[48px] rounded-xl transition flex items-center justify-center gap-2"
                      >
                        <Plus className="w-4 h-4" /> Salvar Medidas
                      </button>
                    </form>
                  </div>
                )}

                {sortedMeasurements.length > 0 && (
                  <div className={`${showMeasForm ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-6`}>
                    {rceValue !== null && rceStatus && latestWaistEntry && (
                      <div className={`rounded-3xl p-5 border space-y-2 ${rceStatus.cls}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider">
                            Relação Cintura-Estatura (RCE)
                          </span>
                          <span className="text-lg font-black tabular-nums">
                            {rceValue.toFixed(2)} · {rceStatus.label}
                          </span>
                        </div>
                        <p className="text-xs opacity-90 leading-relaxed">
                          Calculada com cintura de <strong>{latestWaistEntry.waistCm?.toFixed(1)} cm</strong> e altura de{' '}
                          <strong>{heightCm} cm</strong>. {rceStatus.desc}
                        </p>
                      </div>
                    )}

                    <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-4 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-bold text-white flex items-center gap-2">
                            <Ruler className="w-5 h-5 text-emerald-400 shrink-0" />
                            <span>Evolução das Medidas Corporais</span>
                          </h2>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Destaque na cintura, abdômen e quadril em centímetros.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {latestWaist !== null && (
                            <span className="text-xs font-extrabold text-emerald-300 tabular-nums">
                              Cintura atual: {latestWaist.toFixed(1)} cm
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowMeasForm((v) => !v)}
                            className="inline-flex items-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 font-bold text-xs px-3.5 py-2 min-h-[44px] rounded-xl transition whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{showMeasForm ? 'Ocultar formulário' : 'Registrar medidas'}</span>
                          </button>
                        </div>
                      </div>

                      {waistSeries.length > 0 && (
                        <div className="grid grid-cols-3 gap-2.5 text-center">
                          <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-3">
                            <span className="text-[11px] font-semibold text-slate-400 block">Cintura Inicial</span>
                            <span className="text-sm font-extrabold text-white tabular-nums">
                              {firstWaist !== null ? `${firstWaist.toFixed(1)} cm` : '--'}
                            </span>
                          </div>
                          <div className="bg-slate-950/75 border border-emerald-500/30 rounded-2xl p-3">
                            <span className="text-[11px] font-semibold text-emerald-300 block">Cintura Atual</span>
                            <span className="text-sm font-extrabold text-emerald-400 tabular-nums">
                              {latestWaist !== null ? `${latestWaist.toFixed(1)} cm` : '--'}
                            </span>
                          </div>
                          <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-3">
                            <span className="text-[11px] font-semibold text-slate-400 block">Diferença</span>
                            <span
                              className={`text-sm font-extrabold tabular-nums ${
                                waistDelta === null
                                  ? 'text-slate-400'
                                  : waistDelta < 0
                                    ? 'text-emerald-400'
                                    : waistDelta > 0
                                      ? 'text-amber-300'
                                      : 'text-slate-200'
                              }`}
                            >
                              {waistDelta === null
                                ? '--'
                                : `${waistDelta > 0 ? '+' : ''}${waistDelta.toFixed(1)} cm`}
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="h-64 w-full">
                        <canvas ref={measCanvasRef} />
                      </div>
                    </div>

                    <div className="bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 min-w-0">
                      <h3 className="text-base font-bold text-white mb-4">Histórico de Medidas</h3>
                      <div className="divide-y divide-slate-800">
                        {sortedMeasurements
                          .slice()
                          .reverse()
                          .map((item) => (
                            <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                                    {formatDateBR(item.date)}
                                  </span>
                                  {item.note && <span className="text-xs text-slate-400">· {item.note}</span>}
                                </div>
                                <div className="flex flex-wrap gap-2 text-xs text-slate-200 tabular-nums">
                                  {item.waistCm !== undefined && <span>Cintura: <strong>{item.waistCm.toFixed(1)} cm</strong></span>}
                                  {item.abdomenCm !== undefined && <span>Abdômen: <strong>{item.abdomenCm.toFixed(1)} cm</strong></span>}
                                  {item.hipCm !== undefined && <span>Quadril: <strong>{item.hipCm.toFixed(1)} cm</strong></span>}
                                  {item.chestCm !== undefined && <span>Tórax: <strong>{item.chestCm.toFixed(1)} cm</strong></span>}
                                  {item.armCm !== undefined && <span>Braço: <strong>{item.armCm.toFixed(1)} cm</strong></span>}
                                  {item.thighCm !== undefined && <span>Coxa: <strong>{item.thighCm.toFixed(1)} cm</strong></span>}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteBodyMeasurement(item.id)}
                                aria-label={`Excluir medição de ${formatDateBR(item.date)}`}
                                className="text-slate-400 hover:text-rose-400 transition min-h-[44px] min-w-[44px] px-2 shrink-0 inline-flex items-center justify-center gap-1 text-xs rounded-xl"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SEÇÃO 5: CONQUISTAS */}
          <div
            ref={achievementsRef}
            id="sec-conquistas"
            className="scroll-mt-20 bg-slate-900 rounded-3xl p-4 sm:p-6 border border-slate-800 space-y-5 min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="bg-amber-500/15 text-amber-400 p-2.5 rounded-2xl shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-white">Desafios e Medalhas de Consistência</h2>
                  <p className="text-xs text-slate-400">
                    Conquistas desbloqueadas pelo seu histórico real de refeições, água, treinos e pesagens.
                  </p>
                </div>
              </div>
              <span className="text-xs font-extrabold text-amber-300 tabular-nums">
                {unlockedCount} de {achievements.length} conquistadas
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {achievements.map((item) => {
                const pct = Math.min(100, Math.round((item.current / Math.max(1, item.target)) * 100));
                const barColor =
                  item.tone === 'sky'
                    ? 'bg-sky-400'
                    : item.tone === 'rose'
                      ? 'bg-rose-400'
                      : item.tone === 'amber'
                        ? 'bg-amber-400'
                        : 'bg-emerald-400';

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition ${
                      item.unlocked
                        ? 'bg-slate-950/90 border-emerald-500/40'
                        : 'bg-slate-950/45 border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`p-2 rounded-xl shrink-0 ${
                          item.unlocked
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        {item.unlocked ? <Award className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      </div>
                      <span
                        className={`text-[11px] font-bold tabular-nums text-right ${
                          item.unlocked ? 'text-emerald-400' : 'text-slate-300'
                        }`}
                      >
                        {item.current}/{item.target} {item.unitLabel}
                        {item.unlocked ? ' · Conquistada' : ''}
                      </span>
                    </div>

                    <div>
                      <h3 className={`text-sm font-extrabold leading-tight ${item.unlocked ? 'text-white' : 'text-slate-200'}`}>
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1 leading-snug">
                        {item.description}
                      </p>
                    </div>

                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.unlocked ? 'bg-emerald-400' : barColor
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {onAddWorkout && onUpdateWorkout && onRemoveWorkout && (
        <WorkoutModal
          open={workoutModalOpen}
          selectedDateLabel={formatDateBR(workoutModalDateISO)}
          userWeightKg={latest?.weight ?? profile.weight}
          workouts={activeWorkoutDayWorkouts}
          workoutCalorieCredit={workoutCalorieCredit}
          onToggleCalorieCredit={(enabled) => onToggleWorkoutCalorieCredit?.(enabled)}
          onAddWorkout={(entry) => onAddWorkout(entry, workoutModalDateISO)}
          onUpdateWorkout={(updated) => onUpdateWorkout(updated, workoutModalDateISO)}
          onRemoveWorkout={(id) => onRemoveWorkout(id, workoutModalDateISO)}
          onClose={() => setWorkoutModalOpen(false)}
        />
      )}
    </section>
  );
};
