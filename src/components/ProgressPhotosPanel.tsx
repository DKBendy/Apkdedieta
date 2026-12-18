import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Cloud,
  Lock,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FeedbackCallback, ProgressPhotoEntry, ProgressPhotoPose } from '../types/nutriflow';
import { formatDateBR, getTodayISO } from '../utils/calculations';
import {
  PHOTO_POSE_LABELS,
  compressProgressPhotoFile,
  deleteProgressPhoto,
  listProgressPhotos,
  saveProgressPhoto,
} from '../utils/progressPhotosDb';
import { ThemedDatePicker } from './ThemedPickers';

interface ProgressPhotosPanelProps {
  currentWeightKg?: number;
  cloudConnected?: boolean;
  photosRefreshNonce?: number;
  onSyncPhotoUpload?: (entry: ProgressPhotoEntry) => Promise<void>;
  onSyncPhotoDelete?: (id: string) => Promise<void>;
  onFeedback: FeedbackCallback;
}

export const ProgressPhotosPanel: React.FC<ProgressPhotosPanelProps> = ({
  currentWeightKg,
  cloudConnected = false,
  photosRefreshNonce = 0,
  onSyncPhotoUpload,
  onSyncPhotoDelete,
  onFeedback,
}) => {
  const [photos, setPhotos] = useState<ProgressPhotoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [photoDate, setPhotoDate] = useState(getTodayISO());
  const [pose, setPose] = useState<ProgressPhotoPose>('frente');
  const [weightInput, setWeightInput] = useState(() =>
    currentWeightKg ? currentWeightKg.toFixed(1) : '',
  );
  const [noteInput, setNoteInput] = useState('');

  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    listProgressPhotos()
      .then((list) => {
        if (!active) return;
        setPhotos(list);
        if (list.length >= 2) {
          setBeforeId((prev) => prev || list[0].id);
          setAfterId((prev) => prev || list[list.length - 1].id);
        } else if (list.length === 1) {
          setBeforeId(list[0].id);
          setAfterId(list[0].id);
        } else {
          setBeforeId('');
          setAfterId('');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [photosRefreshNonce]);

  const beforePhoto = useMemo(
    () => photos.find((p) => p.id === beforeId) || photos[0] || null,
    [photos, beforeId],
  );

  const afterPhoto = useMemo(
    () => photos.find((p) => p.id === afterId) || photos[photos.length - 1] || null,
    [photos, afterId],
  );

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSaving(true);
    try {
      const dataUrl = await compressProgressPhotoFile(file);
      const parsedWeight = Number(weightInput);
      const safeWeight =
        weightInput.trim() && Number.isFinite(parsedWeight) && parsedWeight >= 20 && parsedWeight <= 400
          ? Math.round(parsedWeight * 10) / 10
          : undefined;

      const entry: ProgressPhotoEntry = {
        id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: photoDate || getTodayISO(),
        pose,
        weightKg: safeWeight,
        note: noteInput.trim().slice(0, 120),
        dataUrl,
        createdAt: Date.now(),
      };

      await saveProgressPhoto(entry);
      if (cloudConnected && onSyncPhotoUpload) {
        try {
          await onSyncPhotoUpload(entry);
        } catch {
          // Local copy preserved even if offline
        }
      }
      const updated = await listProgressPhotos();
      setPhotos(updated);
      if (updated.length === 1) {
        setBeforeId(updated[0].id);
        setAfterId(updated[0].id);
      } else if (updated.length >= 2) {
        if (!beforeId) setBeforeId(updated[0].id);
        setAfterId(entry.id);
      }
      setNoteInput('');
      onFeedback(
        'Foto Salva',
        cloudConnected
          ? 'Sua foto de progresso foi salva no aparelho e sincronizada na sua conta.'
          : 'Sua foto de progresso foi salva com privacidade neste aparelho.',
        'success',
      );
    } catch {
      onFeedback('Erro na Foto', 'Não foi possível processar a imagem selecionada.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteProgressPhoto(id);
      if (cloudConnected && onSyncPhotoDelete) {
        try {
          await onSyncPhotoDelete(id);
        } catch {
          // Ignore network error during delete
        }
      }
      const updated = await listProgressPhotos();
      setPhotos(updated);
      if (beforeId === id) setBeforeId(updated[0]?.id || '');
      if (afterId === id) setAfterId(updated[updated.length - 1]?.id || '');
      onFeedback('Foto Removida', 'A foto selecionada foi excluída.', 'success');
    } catch {
      onFeedback('Erro ao Excluir', 'Não foi possível remover a foto selecionada.', 'error');
    }
  };

  const weightDiff =
    beforePhoto?.weightKg !== undefined && afterPhoto?.weightKg !== undefined
      ? Math.round((afterPhoto.weightKg - beforePhoto.weightKg) * 10) / 10
      : null;

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 rounded-3xl p-6 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Camera className="w-5 h-5 text-emerald-400" />
              <span>Fotos de Progresso (Antes e Depois)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Compare sua evolução visual ao longo das semanas com total privacidade.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-slate-950 border border-slate-800 text-slate-300 px-3 py-1.5 rounded-xl">
            {cloudConnected ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Salvas no aparelho e na conta</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Salvas apenas neste aparelho</span>
              </>
            )}
          </div>
        </div>

        {/* Formulário de adição */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Data da Foto</label>
              <ThemedDatePicker
                title="Data da Foto"
                ariaLabel="Data da Foto"
                value={photoDate}
                onChange={setPhotoDate}
                markedDates={new Set(photos.map((p) => p.date))}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Ângulo / Pose</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['frente', 'lado', 'costas'] as ProgressPhotoPose[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPose(p)}
                    className={`py-2.5 px-2 min-h-[44px] rounded-xl text-xs font-bold border transition ${
                      pose === p
                        ? 'bg-emerald-500 text-white border-emerald-400'
                        : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {p === 'frente' ? 'Frente' : p === 'lado' ? 'Lado' : 'Costas'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Peso na foto (kg)</label>
              <input
                type="number"
                step="0.1"
                min={20}
                max={400}
                placeholder="Opcional"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white tabular-nums outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-6">
              <input
                type="text"
                maxLength={120}
                placeholder="Observação opcional (ex: Em jejum, pós-treino)"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="sm:col-span-6 flex flex-wrap gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleFileChosen}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChosen}
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => cameraInputRef.current?.click()}
                className="flex-1 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-xs px-3.5 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Camera className="w-4 h-4" /> {saving ? 'Salvando...' : 'Tirar Foto'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs px-3.5 py-2.5 min-h-[44px] rounded-xl transition flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-4 h-4" /> Da Galeria
              </button>
            </div>
          </div>
        </div>

        {/* Comparador Antes vs Depois */}
        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400">Carregando fotos...</div>
        ) : photos.length === 0 ? (
          <div className="bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl p-8 text-center space-y-1.5">
            <Plus className="w-6 h-6 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-300">Nenhuma foto de evolução salva ainda</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {cloudConnected
                ? 'Tire ou envie sua primeira foto acima. Elas ficam armazenadas com segurança neste aparelho e na sua conta Google.'
                : 'Tire ou envie sua primeira foto acima. Entre com sua conta Google para sincronizar também na nuvem.'}
            </p>
          </div>
        ) : (
          <>
            {photos.length >= 2 && beforePhoto && afterPhoto && (
              <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                    <ArrowLeftRight className="w-4 h-4 text-sky-400" /> Comparação Lado a Lado
                  </h3>
                  {weightDiff !== null && (
                    <span
                      className={`text-xs font-extrabold tabular-nums px-2.5 py-1 rounded-lg border ${
                        weightDiff < 0
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          : weightDiff > 0
                            ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      Diferença: {weightDiff > 0 ? `+${weightDiff.toFixed(1)}` : weightDiff.toFixed(1)} kg
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        Antes
                      </span>
                      <select
                        aria-label="Selecionar foto Antes"
                        value={beforePhoto.id}
                        onChange={(e) => setBeforeId(e.target.value)}
                        className="bg-slate-900 border border-slate-700 text-[11px] text-white rounded-lg px-2 py-1 max-w-[140px]"
                      >
                        {photos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatDateBR(p.date)} · {PHOTO_POSE_LABELS[p.pose]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 relative">
                      <img
                        src={beforePhoto.dataUrl}
                        alt={`Antes - ${formatDateBR(beforePhoto.date)}`}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-slate-950/80 backdrop-blur-sm px-2.5 py-1.5 text-[11px] flex items-center justify-between tabular-nums">
                        <span className="font-bold text-white">{formatDateBR(beforePhoto.date)}</span>
                        {beforePhoto.weightKg !== undefined && (
                          <span className="text-sky-300 font-extrabold">{beforePhoto.weightKg.toFixed(1)} kg</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                        Depois
                      </span>
                      <select
                        aria-label="Selecionar foto Depois"
                        value={afterPhoto.id}
                        onChange={(e) => setAfterId(e.target.value)}
                        className="bg-slate-900 border border-slate-700 text-[11px] text-white rounded-lg px-2 py-1 max-w-[140px]"
                      >
                        {photos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {formatDateBR(p.date)} · {PHOTO_POSE_LABELS[p.pose]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-slate-900 border border-emerald-500/40 relative">
                      <img
                        src={afterPhoto.dataUrl}
                        alt={`Depois - ${formatDateBR(afterPhoto.date)}`}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 inset-x-0 bg-slate-950/80 backdrop-blur-sm px-2.5 py-1.5 text-[11px] flex items-center justify-between tabular-nums">
                        <span className="font-bold text-white">{formatDateBR(afterPhoto.date)}</span>
                        {afterPhoto.weightKg !== undefined && (
                          <span className="text-emerald-300 font-extrabold">{afterPhoto.weightKg.toFixed(1)} kg</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Galeria de registros */}
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">
                Galeria Salva ({photos.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {photos
                  .slice()
                  .reverse()
                  .map((p) => (
                    <div
                      key={p.id}
                      className="bg-slate-950/75 border border-slate-800 rounded-2xl overflow-hidden flex flex-col"
                    >
                      <div className="aspect-[3/4] bg-slate-900 relative">
                        <img
                          src={p.dataUrl}
                          alt={`${PHOTO_POSE_LABELS[p.pose]} em ${formatDateBR(p.date)}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          aria-label="Excluir foto"
                          className="absolute top-2 right-2 bg-slate-950/80 hover:bg-rose-600 text-slate-200 hover:text-white p-1.5 rounded-lg transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <div className="flex items-center justify-between gap-1 text-xs tabular-nums">
                          <span className="font-bold text-white">{formatDateBR(p.date)}</span>
                          {p.weightKg !== undefined && (
                            <span className="font-extrabold text-sky-300">{p.weightKg.toFixed(1)} kg</span>
                          )}
                        </div>
                        <p className="text-[11px] text-emerald-400 font-semibold">
                          {PHOTO_POSE_LABELS[p.pose]}
                        </p>
                        {p.note && <p className="text-[11px] text-slate-400 truncate">{p.note}</p>}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
