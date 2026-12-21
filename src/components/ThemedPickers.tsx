import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import { formatDateBR, getOffsetDateISO, getTodayISO, normalizeSearchText } from '../utils/calculations';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

export interface ThemedSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  tag?: string;
}

interface ThemedSelectProps {
  value: string;
  options: ThemedSelectOption[];
  onChange: (value: string) => void;
  title?: string;
  subtitle?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  emptyText?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  value,
  options,
  onChange,
  title = 'Selecionar opção',
  subtitle,
  placeholder = 'Selecione...',
  searchPlaceholder = 'Buscar na lista...',
  searchable,
  emptyText = 'Nenhuma opção encontrada.',
  disabled = false,
  ariaLabel,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selectedItemRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(open);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  );

  const shouldShowSearch = searchable !== undefined ? searchable : options.length > 8;

  const filteredOptions = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return options;
    return options.filter((opt) => {
      const hay = normalizeSearchText(`${opt.label} ${opt.sublabel || ''} ${opt.badge || ''}`);
      return hay.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    const focusTimer = window.setTimeout(() => {
      if (shouldShowSearch) {
        searchInputRef.current?.focus();
      }
      selectedItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, 40);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, shouldShowSearch]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen(true)}
        className={`w-full bg-slate-950 border border-slate-800 hover:border-slate-700 disabled:opacity-50 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 transition flex items-center justify-between gap-2 text-left ${className}`}
      >
        <span className="truncate min-w-0">
          {selectedOption ? (
            <>
              <span>{selectedOption.label}</span>
              {selectedOption.badge && (
                <span className="ml-1.5 text-xs text-slate-400 font-normal tabular-nums">
                  ({selectedOption.badge})
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-500">{placeholder}</span>
          )}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 touch-none overscroll-contain"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl flex flex-col max-h-[82vh] overflow-hidden touch-auto"
            >
              <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3.5 border-b border-slate-800 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">{title}</h3>
                  {subtitle && (
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar seletor"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {shouldShowSearch && (
                <div className="px-4 pt-3 pb-1 shrink-0">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-9 py-2.5 min-h-[44px] text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                    {query && (
                      <button
                        type="button"
                        aria-label="Limpar busca"
                        onClick={() => setQuery('')}
                        className="absolute right-2 top-2 p-1.5 text-slate-400 hover:text-white rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="overflow-y-auto overscroll-contain touch-pan-y p-3.5 space-y-1.5 flex-1">
                {filteredOptions.length === 0 ? (
                  <div className="text-center py-8 bg-slate-950/60 border border-dashed border-slate-800 rounded-2xl px-4">
                    <p className="text-xs font-semibold text-slate-300">{emptyText}</p>
                  </div>
                ) : (
                  filteredOptions.map((opt) => {
                    const active = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        ref={active ? selectedItemRef : null}
                        type="button"
                        onClick={() => handleSelect(opt.value)}
                        className={`w-full min-h-[46px] rounded-2xl px-3.5 py-2.5 border text-left flex items-center justify-between gap-3 transition ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500/45 text-white'
                            : 'bg-slate-950/70 border-slate-800/90 text-slate-200 hover:bg-slate-800/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold leading-snug">
                              {opt.label}
                            </span>
                            {opt.tag && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                                {opt.tag}
                              </span>
                            )}
                          </div>
                          {opt.sublabel && (
                            <span className="block text-[11px] text-slate-400 mt-0.5 leading-snug">
                              {opt.sublabel}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {opt.badge && (
                            <span
                              className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                                active
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-900 text-slate-300'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                              active
                                ? 'bg-emerald-500 border-emerald-400 text-white'
                                : 'border-slate-700 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

interface ThemedDatePickerProps {
  value: string;
  todayISO?: string;
  onChange: (nextISO: string) => void;
  title?: string;
  markedDates?: Set<string>;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
}

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function parseISOYearMonth(iso: string): { year: number; month: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (m) {
    return { year: Number(m[1]), month: Math.max(0, Math.min(11, Number(m[2]) - 1)) };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function toISODate(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export const ThemedDatePicker: React.FC<ThemedDatePickerProps> = ({
  value,
  todayISO: todayISOProp,
  onChange,
  title = 'Escolher Data',
  markedDates,
  compact = false,
  ariaLabel = 'Data selecionada',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const initialYM = parseISOYearMonth(value);
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [monthMode, setMonthMode] = useState(false);

  const todayISO = todayISOProp || getTodayISO();

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const ym = parseISOYearMonth(value);
    setViewYear(ym.year);
    setViewMonth(ym.month);
    setMonthMode(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, value]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toISODate(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const chooseDate = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={
          compact
            ? `inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 min-h-[40px] sm:min-h-[44px] text-[11px] sm:text-xs font-semibold text-slate-100 hover:bg-slate-700/50 transition tabular-nums whitespace-nowrap ${className}`
            : `w-full bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500 transition flex items-center justify-between gap-2 ${className}`
        }
      >
        <span>{formatDateBR(value)}</span>
        <CalendarDays className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 touch-none overscroll-contain"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-4 sm:p-5 shadow-2xl space-y-3.5 max-h-[88vh] overflow-y-auto overscroll-contain touch-pan-y"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="bg-emerald-500/15 text-emerald-400 p-1.5 rounded-xl">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-white">{title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar calendário"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Barra de mês e ano */}
              <div className="flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-2xl p-1.5">
                <button
                  type="button"
                  aria-label="Mês anterior"
                  onClick={() => (monthMode ? setViewYear((y) => y - 1) : stepMonth(-1))}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMonthMode((prev) => !prev)}
                  className="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold text-white hover:bg-slate-800 transition flex items-center gap-1"
                >
                  <span>
                    {monthMode ? viewYear : `${MONTHS_PT[viewMonth]} ${viewYear}`}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-emerald-400 transition-transform ${monthMode ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() => (monthMode ? setViewYear((y) => y + 1) : stepMonth(1))}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {monthMode ? (
                <div className="grid grid-cols-3 gap-2">
                  {MONTHS_PT.map((mName, idx) => {
                    const active = idx === viewMonth;
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => {
                          setViewMonth(idx);
                          setMonthMode(false);
                        }}
                        className={`min-h-[44px] rounded-xl text-xs font-bold border transition ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {mName.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {WEEKDAYS_PT.map((w) => (
                      <span key={w} className="text-[11px] font-bold text-slate-500 py-1">
                        {w}
                      </span>
                    ))}
                    {calendarCells.map((cell, idx) => {
                      if (!cell.day || !cell.iso) {
                        return <div key={`empty-${idx}`} className="min-h-[40px]" />;
                      }
                      const isSelected = cell.iso === value;
                      const isToday = cell.iso === todayISO;
                      const hasMark = markedDates?.has(cell.iso);
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => chooseDate(cell.iso!)}
                          aria-label={`${formatDateBR(cell.iso!)}${isToday ? ' (Hoje)' : ''}${hasMark ? ' · Com registros' : ''}`}
                          className={`min-h-[42px] rounded-xl text-xs font-bold tabular-nums flex flex-col items-center justify-center relative transition border ${
                            isSelected && isToday
                              ? 'bg-emerald-500 border-emerald-300 ring-2 ring-sky-400/75 text-white font-extrabold'
                              : isSelected
                                ? 'bg-emerald-500 border-emerald-400 text-white font-extrabold'
                                : isToday
                                  ? 'bg-sky-500/15 border-sky-400/80 text-sky-200 font-extrabold hover:bg-sky-500/25'
                                  : 'bg-slate-950/60 border-transparent text-slate-200 hover:bg-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <span>{cell.day}</span>
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                              hasMark
                                ? isSelected
                                  ? 'bg-white'
                                  : 'bg-emerald-400'
                                : 'bg-transparent'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] text-slate-400 pt-0.5">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded border border-sky-400/80 bg-sky-500/20 inline-block" />
                      Hoje
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" />
                      Selecionado
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                      Com registro
                    </span>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => chooseDate(getOffsetDateISO(todayISO, -1))}
                    className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 transition"
                  >
                    Ontem
                  </button>
                  <button
                    type="button"
                    onClick={() => chooseDate(todayISO)}
                    className="px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 transition"
                  >
                    Hoje
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
