import type { ProgressPhotoEntry, ProgressPhotoPose } from '../types/nutriflow';

const DB_NAME = 'nutriflow_progress_photos_db';
const DB_VERSION = 1;
const STORE_NAME = 'photos';

function openPhotosDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste ambiente.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Erro ao abrir fotos locais.'));
  });
}

export async function listProgressPhotos(): Promise<ProgressPhotoEntry[]> {
  try {
    const db = await openPhotosDb();
    return await new Promise<ProgressPhotoEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as ProgressPhotoEntry[]) : [];
        rows.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
        resolve(rows);
      };
      req.onerror = () => reject(req.error || new Error('Erro ao carregar fotos.'));
    });
  } catch {
    return [];
  }
}

export async function saveProgressPhoto(entry: ProgressPhotoEntry): Promise<void> {
  const db = await openPhotosDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Erro ao salvar foto.'));
  });
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  const db = await openPhotosDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Erro ao excluir foto.'));
  });
}

export async function upsertProgressPhotoList(entries: ProgressPhotoEntry[]): Promise<void> {
  if (entries.length === 0) return;
  try {
    const db = await openPhotosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const entry of entries) {
        if (entry && entry.id && entry.dataUrl) {
          store.put(entry);
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Erro ao sincronizar fotos locais.'));
    });
  } catch {
    // Ignora se IndexedDB não estiver disponível
  }
}

export async function clearAllProgressPhotos(): Promise<void> {
  try {
    const db = await openPhotosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Erro ao limpar fotos.'));
    });
  } catch {
    // Ignora se IndexedDB não estiver disponível
  }
}

export async function compressProgressPhotoFile(file: File): Promise<string> {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = imgUrl;
    });

    const maxDim = 760;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Falha ao processar imagem.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    if (dataUrl.length > 360000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.56);
    }
    if (dataUrl.length > 420000) {
      const smallCanvas = document.createElement('canvas');
      smallCanvas.width = Math.max(1, Math.round(targetW * 0.75));
      smallCanvas.height = Math.max(1, Math.round(targetH * 0.75));
      const smallCtx = smallCanvas.getContext('2d');
      if (smallCtx) {
        smallCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
        dataUrl = smallCanvas.toDataURL('image/jpeg', 0.52);
      }
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export const PHOTO_POSE_LABELS: Record<ProgressPhotoPose, string> = {
  frente: 'Frente',
  lado: 'Perfil / Lado',
  costas: 'Costas',
};
