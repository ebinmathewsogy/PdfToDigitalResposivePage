/**
 * Shared lazy-loaded Tesseract.js OCR helper for scanned PDFs and scanned document images.
 * Reuses one worker across multiple pages of the same conversion to avoid reloading language data.
 */

export interface OcrResult {
  text: string;
  confidence: number;
}

interface TesseractWorkerLike {
  recognize: (
    image: HTMLCanvasElement | HTMLImageElement | string
  ) => Promise<{ data: { text: string; confidence: number } }>;
  terminate: () => Promise<unknown>;
}

export interface OcrSession {
  recognize: (
    image: HTMLCanvasElement | HTMLImageElement | string,
    onPct?: (pct: number) => void
  ) => Promise<OcrResult>;
  dispose: () => Promise<void>;
}

export async function createOcrSession(
  onStatus?: (stage: string, pct?: number) => void
): Promise<OcrSession> {
  let worker: TesseractWorkerLike | null = null;
  let activeProgressCb: ((pct: number) => void) | null = null;

  const ensureWorker = async (): Promise<TesseractWorkerLike> => {
    if (worker) return worker;
    onStatus?.('Loading OCR engine…', 0);
    const tesseract = await import('tesseract.js');
    const created = await tesseract.createWorker('eng', 1, {
      logger: (msg: { status?: string; progress?: number }) => {
        if (typeof msg.progress === 'number') {
          const pct = Math.round(msg.progress * 100);
          activeProgressCb?.(pct);
          if (msg.status === 'recognizing text') {
            onStatus?.('Reading scanned text…', pct);
          }
        }
      },
    });
    worker = created as unknown as TesseractWorkerLike;
    return worker;
  };

  return {
    async recognize(image, onPct) {
      activeProgressCb = onPct ?? null;
      try {
        const w = await ensureWorker();
        const { data } = await w.recognize(image);
        return {
          text: (data?.text ?? '').trim(),
          confidence: typeof data?.confidence === 'number' ? data.confidence : 0,
        };
      } finally {
        activeProgressCb = null;
      }
    },
    async dispose() {
      if (worker) {
        try {
          await worker.terminate();
        } catch {
          // Ignore worker shutdown errors
        }
        worker = null;
      }
    },
  };
}

/**
 * Converts a canvas/image into a high-contrast grayscale canvas to improve OCR accuracy
 * on photographed or faint scanned pages.
 */
export function prepareCanvasForOcr(
  source: HTMLCanvasElement | HTMLImageElement,
  targetMaxSide = 2200
): HTMLCanvasElement {
  const naturalW =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const naturalH =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  const maxSide = Math.max(naturalW, naturalH, 1);
  let scale = 1;
  if (maxSide > targetMaxSide) {
    scale = targetMaxSide / maxSide;
  } else if (maxSide < 1000) {
    // Slightly upscale smaller images so small fonts recognize cleanly
    scale = Math.min(2.2, 1400 / maxSide);
  }

  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(naturalW * scale));
  out.height = Math.max(1, Math.round(naturalH * scale));
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, out.width, out.height);

  try {
    const imgData = ctx.getImageData(0, 0, out.width, out.height);
    const d = imgData.data;
    // Gentle grayscale + contrast stretch
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Slight soft contrast curve around mid-tone
      const boosted = gray > 215 ? 255 : gray < 50 ? 0 : Math.min(255, Math.max(0, (gray - 128) * 1.18 + 128));
      d[i] = boosted;
      d[i + 1] = boosted;
      d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Fallback to unmodified canvas if pixel access is blocked
  }

  return out;
}
