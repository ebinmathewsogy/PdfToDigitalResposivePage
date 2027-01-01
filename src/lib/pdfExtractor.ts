import { createOcrSession, prepareCanvasForOcr, type OcrSession } from '@/src/lib/ocrEngine';
import type { FigureKind, ParsedDocument, TextBlock, TextBlockType } from '@/src/types/document';

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  hasEOL: boolean;
}

interface TextLine {
  y: number;
  x: number;
  endX: number;
  text: string;
  height: number;
  isBold: boolean;
  hasMathFont: boolean;
  pageNumber: number;
  isTopOrBottomEdge: boolean;
}

interface PdfRegionBox {
  /** Viewport-space pixel coordinates at scale 1 */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: FigureKind;
  /** Original PDF user-space Y (larger = higher on page) for reading-order insertion */
  pdfTopY: number;
  label: string;
}

interface ExtractedFigure {
  pageNumber: number;
  pdfTopY: number;
  kind: FigureKind;
  label: string;
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
}

const MATH_SYMBOL_RE =
  /[∫∑∏√∞±×÷≤≥≠≈≡∂∇∆∈∉⊂⊃∪∩→↔⇒⇔∀∃∝∠⊥∥⋅∙⊗⊕αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ]/;

const MATH_FONT_RE =
  /cmmi|cmsy|cmex|cmr\d|cambria.?math|stix|latinmodern.*math|asana|symbol|euclid|mt.?extra|math/i;

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\u00A0/g, ' ')
    .replace(/\u00AD/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyPageNumberOnly(text: string): boolean {
  const trimmed = text.trim();
  return (
    /^\d{1,4}$/.test(trimmed) ||
    /^page\s+\d{1,4}(\s+of\s+\d{1,4})?$/i.test(trimmed) ||
    /^[—–\-•]\s*\d{1,4}\s*[—–\-•]$/.test(trimmed) ||
    /^[ivxlcdm]{1,6}$/i.test(trimmed)
  );
}

function joinBrokenLines(lines: string[]): string {
  let result = '';
  for (let i = 0; i < lines.length; i++) {
    const part = lines[i].trim();
    if (!part) continue;
    if (!result) {
      result = part;
      continue;
    }
    if (/[a-zA-Z]-$/.test(result) && /^[a-z]/.test(part)) {
      result = result.slice(0, -1) + part;
    } else {
      result += ' ' + part;
    }
  }
  return normalizeWhitespace(result);
}

function isEquationLine(line: TextLine): boolean {
  const t = line.text.trim();
  if (!t || t.length > 105) return false;
  // Avoid flagging normal prose sentences that merely mention a single symbol
  const words = t.split(/\s+/);
  const longWords = words.filter((w) => /^[A-Za-z]{5,}[.,;:]?$/.test(w));
  if (longWords.length >= 4 && !MATH_SYMBOL_RE.test(t)) return false;

  if (MATH_SYMBOL_RE.test(t)) {
    // At least one math symbol and relatively concise line
    if (longWords.length <= 3 || /[=^_+\-*/]/.test(t)) {
      return true;
    }
  }

  if (line.hasMathFont && /[=+\-*/^_0-9(){}\[\]]/.test(t) && longWords.length <= 2) {
    return true;
  }

  // Classic algebraic equation patterns like "E = mc^2", "f(x) = 3x + 2", "y = mx + b"
  const operatorCount = (t.match(/[=+\-*/^<>]|÷|×|±/g) || []).length;
  const hasEquals = t.includes('=');
  if (hasEquals && operatorCount >= 1 && longWords.length <= 2 && t.length <= 72) {
    return true;
  }
  if (operatorCount >= 3 && words.length <= 12 && longWords.length <= 1) {
    return true;
  }

  return false;
}

function classifyHeading(
  text: string,
  lineHeight: number,
  medianHeight: number,
  isBold: boolean
): TextBlockType {
  const len = text.length;
  const endsWithSentencePunct = /[.!?;:]$/.test(text) && !/^chapter\s+\d+/i.test(text);

  if (len <= 90 && /^((chapter|part|section|book)\s+[\divxlcdm]+)/i.test(text)) {
    return 'heading';
  }
  if (len <= 110 && lineHeight >= medianHeight * 1.32 && !endsWithSentencePunct) {
    return 'heading';
  }
  if (len <= 95 && lineHeight >= medianHeight * 1.14 && !endsWithSentencePunct) {
    return 'subheading';
  }
  if (len <= 78 && isBold && !endsWithSentencePunct && text.split(/\s+/).length <= 12) {
    return 'subheading';
  }
  return 'paragraph';
}

function makeTitleFromFileName(fileName: string): string {
  const clean = fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Untitled Book';
  return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

/** 2D affine matrix multiplication [a, b, c, d, e, f] */
function multiplyMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMatrix(m: number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function boxesOverlapOrClose(a: PdfRegionBox, b: PdfRegionBox, pad = 10): boolean {
  return !(
    a.x2 + pad < b.x1 ||
    b.x2 + pad < a.x1 ||
    a.y2 + pad < b.y1 ||
    b.y2 + pad < a.y1
  );
}

function mergeRegionBoxes(boxes: PdfRegionBox[]): PdfRegionBox[] {
  const merged: PdfRegionBox[] = [];
  for (const box of boxes) {
    let didMerge = false;
    for (const existing of merged) {
      if (existing.kind === box.kind && boxesOverlapOrClose(existing, box, box.kind === 'equation' ? 14 : 6)) {
        existing.x1 = Math.min(existing.x1, box.x1);
        existing.y1 = Math.min(existing.y1, box.y1);
        existing.x2 = Math.max(existing.x2, box.x2);
        existing.y2 = Math.max(existing.y2, box.y2);
        existing.pdfTopY = Math.max(existing.pdfTopY, box.pdfTopY);
        if (!existing.label && box.label) existing.label = box.label;
        didMerge = true;
        break;
      }
    }
    if (!didMerge) {
      merged.push({ ...box });
    }
  }
  return merged;
}

/**
 * Crops a rectangular region from the rendered page canvas and trims pure uniform white margins.
 */
function cropCanvasRegion(
  sourceCanvas: HTMLCanvasElement,
  box: PdfRegionBox,
  renderScale: number,
  extraPadCss = 10
): { dataUrl: string; width: number; height: number } | null {
  const pad = Math.round(extraPadCss * renderScale);
  const sx = Math.max(0, Math.floor(box.x1 * renderScale) - pad);
  const sy = Math.max(0, Math.floor(box.y1 * renderScale) - pad);
  const ex = Math.min(sourceCanvas.width, Math.ceil(box.x2 * renderScale) + pad);
  const ey = Math.min(sourceCanvas.height, Math.ceil(box.y2 * renderScale) + pad);
  const sw = ex - sx;
  const sh = ey - sy;

  if (sw < 24 || sh < 18) return null;

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = sw;
  cropCanvas.height = sh;
  const ctx = cropCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  // Trim uniform near-white outer margin on equations/diagrams for crisp tight presentation
  if (box.kind === 'equation' || box.kind === 'diagram') {
    try {
      const imgData = ctx.getImageData(0, 0, sw, sh);
      const data = imgData.data;
      let minX = sw;
      let minY = sh;
      let maxX = 0;
      let maxY = 0;
      let foundInk = false;

      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const idx = (y * sw + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          if (r < 246 || g < 246 || b < 246) {
            foundInk = true;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (foundInk && maxX > minX && maxY > minY) {
        const trimPad = Math.round(6 * renderScale);
        const tx = Math.max(0, minX - trimPad);
        const ty = Math.max(0, minY - trimPad);
        const tw = Math.min(sw - tx, maxX - minX + 1 + trimPad * 2);
        const th = Math.min(sh - ty, maxY - minY + 1 + trimPad * 2);

        if (tw >= 20 && th >= 14) {
          const trimmed = document.createElement('canvas');
          trimmed.width = tw;
          trimmed.height = th;
          const tctx = trimmed.getContext('2d');
          if (tctx) {
            tctx.fillStyle = '#FFFFFF';
            tctx.fillRect(0, 0, tw, th);
            tctx.drawImage(cropCanvas, tx, ty, tw, th, 0, 0, tw, th);
            return {
              dataUrl: trimmed.toDataURL('image/png'),
              width: tw,
              height: th,
            };
          }
        }
      }
    } catch {
      // Fallback to untrimmed crop if getImageData is unavailable
    }
  }

  return {
    dataUrl: cropCanvas.toDataURL('image/png'),
    width: sw,
    height: sh,
  };
}

/**
 * Extracts clean text AND crops embedded images, diagrams, and math equations
 * directly inside the browser from an uploaded PDF file.
 */
export async function extractPdfToDocument(
  file: File,
  onProgress?: (currentPage: number, totalPages: number, stage?: string) => void
): Promise<ParsedDocument> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    workerModule.default,
    window.location.href
  ).href;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  let pdfTitle = '';
  let pdfAuthor = '';

  try {
    const meta = await pdf.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (info && typeof info.Title === 'string' && info.Title.trim().length > 1) {
      pdfTitle = normalizeWhitespace(info.Title);
    }
    if (info && typeof info.Author === 'string' && info.Author.trim().length > 1) {
      pdfAuthor = normalizeWhitespace(info.Author);
    }
  } catch {
    // Metadata is optional.
  }

  const OPS = pdfjsLib.OPS;
  const imageOps = new Set<number>(
    [
      OPS.paintImageXObject,
      OPS.paintInlineImageXObject,
      OPS.paintImageXObjectRepeat,
      OPS.paintImageMaskXObject,
    ].filter((v): v is number => typeof v === 'number')
  );

  const allLines: TextLine[] = [];
  const allHeights: number[] = [];
  const edgeLineFrequency = new Map<string, number>();
  const figuresByPage = new Map<number, ExtractedFigure[]>();
  const equationLineKeys = new Set<string>();
  const ocrTextByPage = new Map<number, string>();
  let ocrSession: OcrSession | null = null;

  try {
  for (let p = 1; p <= totalPages; p++) {
    onProgress?.(p, totalPages, 'Extracting text…');
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const styles = (content.styles ?? {}) as Record<string, { fontFamily?: string }>;

    const items: PositionedItem[] = [];
    for (const rawItem of content.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
      const text = rawItem.str;
      if (!text.trim() && !rawItem.hasEOL) continue;
      const transform = rawItem.transform ?? [1, 0, 0, 1, 0, 0];
      const scaleY = Math.hypot(transform[2] ?? 0, transform[3] ?? 0);
      const height = rawItem.height && rawItem.height > 0 ? rawItem.height : scaleY || 11;
      items.push({
        str: text,
        x: transform[4] ?? 0,
        y: transform[5] ?? 0,
        width: rawItem.width ?? 0,
        height,
        fontName: rawItem.fontName ?? '',
        hasEOL: Boolean(rawItem.hasEOL),
      });
    }

    // Group text items into horizontal lines using vertical proximity
    items.sort((a, b) => {
      const yDiff = b.y - a.y;
      if (Math.abs(yDiff) > Math.max(a.height, b.height) * 0.45) {
        return yDiff;
      }
      return a.x - b.x;
    });

    const grouped: PositionedItem[][] = [];
    for (const item of items) {
      const prevLine = grouped[grouped.length - 1];
      if (!prevLine) {
        grouped.push([item]);
        continue;
      }
      const refY = prevLine[0].y;
      const tol = Math.max(item.height, prevLine[0].height) * 0.52;
      if (Math.abs(item.y - refY) <= tol) {
        prevLine.push(item);
      } else {
        grouped.push([item]);
      }
    }

    const pageLines: TextLine[] = [];
    for (let li = 0; li < grouped.length; li++) {
      const row = grouped[li].sort((a, b) => a.x - b.x);
      let lineStr = '';
      let prevEndX: number | null = null;
      let maxHeight = 0;
      let boldWeightCount = 0;
      let nonSpaceCount = 0;
      let hasMathFont = false;
      let maxRightX = row[0].x;

      for (const item of row) {
        const piece = item.str;
        if (!piece) continue;
        if (prevEndX !== null) {
          const gap = item.x - prevEndX;
          const threshold = Math.max(item.height * 0.16, 1.2);
          if (gap > threshold && !lineStr.endsWith(' ') && !piece.startsWith(' ')) {
            lineStr += ' ';
          }
        }
        lineStr += piece;
        const endX = item.x + (item.width || item.height * piece.length * 0.5);
        if (endX > maxRightX) maxRightX = endX;
        prevEndX = endX;

        if (piece.trim().length > 0) {
          maxHeight = Math.max(maxHeight, item.height);
          const styleFamily = styles[item.fontName]?.fontFamily ?? '';
          const fontDesc = `${item.fontName} ${styleFamily}`;
          if (/bold|black|heavy|semibold|demi|medi/i.test(fontDesc)) {
            boldWeightCount += piece.trim().length;
          }
          if (MATH_FONT_RE.test(fontDesc)) {
            hasMathFont = true;
          }
          nonSpaceCount += piece.trim().length;
        }
      }

      const cleaned = normalizeWhitespace(lineStr);
      if (!cleaned) continue;

      const avgHeight = maxHeight || 11;
      const yPos = row[0].y;
      const isEdge =
        yPos > viewport.height * 0.9 ||
        yPos < viewport.height * 0.08 ||
        li === 0 ||
        li === grouped.length - 1;

      if (isEdge && cleaned.length < 90) {
        const key = cleaned.toLowerCase().replace(/\d+/g, '#');
        edgeLineFrequency.set(key, (edgeLineFrequency.get(key) ?? 0) + 1);
      }

      pageLines.push({
        y: yPos,
        x: row[0].x,
        endX: maxRightX,
        text: cleaned,
        height: avgHeight,
        isBold: nonSpaceCount > 0 && boldWeightCount / nonSpaceCount > 0.6,
        hasMathFont,
        pageNumber: p,
        isTopOrBottomEdge: isEdge,
      });

      if (cleaned.length >= 25) {
        allHeights.push(avgHeight);
      }
    }

    // Detect image and equation crop boxes for this page
    const regionBoxes: PdfRegionBox[] = [];

    // 1. Detect embedded images via operator list
    try {
      const opList = await page.getOperatorList();
      const matrixStack: number[][] = [];
      let ctm = [1, 0, 0, 1, 0, 0];

      for (let oi = 0; oi < opList.fnArray.length; oi++) {
        const fn = opList.fnArray[oi];
        const args = opList.argsArray[oi];

        if (fn === OPS.save) {
          matrixStack.push([...ctm]);
        } else if (fn === OPS.restore) {
          ctm = matrixStack.pop() ?? [1, 0, 0, 1, 0, 0];
        } else if (fn === OPS.transform && Array.isArray(args) && args.length === 6) {
          ctm = multiplyMatrix(ctm, args as number[]);
        } else if (imageOps.has(fn)) {
          // Image XObjects draw in unit square [0,0] -> [1,1] transformed by current CTM
          const p0 = applyMatrix(ctm, 0, 0);
          const p1 = applyMatrix(ctm, 1, 0);
          const p2 = applyMatrix(ctm, 0, 1);
          const p3 = applyMatrix(ctm, 1, 1);

          const pdfMinX = Math.min(p0[0], p1[0], p2[0], p3[0]);
          const pdfMaxX = Math.max(p0[0], p1[0], p2[0], p3[0]);
          const pdfMinY = Math.min(p0[1], p1[1], p2[1], p3[1]);
          const pdfMaxY = Math.max(p0[1], p1[1], p2[1], p3[1]);

          const v1 = viewport.convertToViewportPoint(pdfMinX, pdfMaxY);
          const v2 = viewport.convertToViewportPoint(pdfMaxX, pdfMinY);

          const x1 = Math.max(0, Math.min(v1[0], v2[0]));
          const y1 = Math.max(0, Math.min(v1[1], v2[1]));
          const x2 = Math.min(viewport.width, Math.max(v1[0], v2[0]));
          const y2 = Math.min(viewport.height, Math.max(v1[1], v2[1]));

          const w = x2 - x1;
          const h = y2 - y1;
          const areaRatio = (w * h) / Math.max(1, viewport.width * viewport.height);

          // Filter tiny decorative dots/lines and full-page solid/background textures when text exists
          const isReasonableSize = w >= 36 && h >= 28;
          const isNotFullPageBg = areaRatio < 0.92 || pageLines.length < 3;

          if (isReasonableSize && isNotFullPageBg) {
            regionBoxes.push({
              x1,
              y1,
              x2,
              y2,
              kind: 'image',
              pdfTopY: pdfMaxY,
              label: `Figure (page ${p})`,
            });
          }
        }
      }
    } catch {
      // If operator list inspection fails on a quirky PDF, continue extracting text cleanly.
    }

    // 2. Detect math equation lines & group adjacent equation rows into cropped equation boxes
    const eqIndices: number[] = [];
    for (let li = 0; li < pageLines.length; li++) {
      const line = pageLines[li];
      if (!line.isTopOrBottomEdge && isEquationLine(line)) {
        eqIndices.push(li);
      }
    }

    let eqGroup: TextLine[] = [];
    const flushEqGroup = () => {
      if (eqGroup.length === 0) return;
      const minX = Math.min(...eqGroup.map((l) => l.x));
      const maxX = Math.max(...eqGroup.map((l) => l.endX));
      const maxPdfY = Math.max(...eqGroup.map((l) => l.y + l.height * 1.15));
      const minPdfY = Math.min(...eqGroup.map((l) => l.y - l.height * 0.45));
      const vp1 = viewport.convertToViewportPoint(minX, maxPdfY);
      const vp2 = viewport.convertToViewportPoint(maxX, minPdfY);

      const box: PdfRegionBox = {
        x1: Math.max(0, Math.min(vp1[0], vp2[0])),
        y1: Math.max(0, Math.min(vp1[1], vp2[1])),
        x2: Math.min(viewport.width, Math.max(vp1[0], vp2[0])),
        y2: Math.min(viewport.height, Math.max(vp1[1], vp2[1])),
        kind: 'equation',
        pdfTopY: maxPdfY,
        label: eqGroup.map((l) => l.text).join(' '),
      };

      if (box.x2 - box.x1 >= 22 && box.y2 - box.y1 >= 12) {
        regionBoxes.push(box);
        for (const l of eqGroup) {
          equationLineKeys.add(`${p}:${Math.round(l.y)}:${l.text}`);
        }
      }
      eqGroup = [];
    };

    for (const idx of eqIndices) {
      const line = pageLines[idx];
      const prev = eqGroup[eqGroup.length - 1];
      if (prev && Math.abs(prev.y - line.y) > Math.max(prev.height, line.height) * 2.5) {
        flushEqGroup();
      }
      eqGroup.push(line);
    }
    flushEqGroup();

    const mergedBoxes = mergeRegionBoxes(regionBoxes);

    // Render page once and crop every detected image / equation
    if (mergedBoxes.length > 0 && typeof document !== 'undefined') {
      try {
        const maxSide = Math.max(viewport.width, viewport.height);
        const renderScale = Math.min(2, Math.max(1.25, 1900 / Math.max(1, maxSide)));
        const scaledVp = page.getViewport({ scale: renderScale });
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = Math.ceil(scaledVp.width);
        pageCanvas.height = Math.ceil(scaledVp.height);
        const ctx = pageCanvas.getContext('2d');

        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          await page.render({ canvas: pageCanvas, canvasContext: ctx, viewport: scaledVp }).promise;

          const extracted: ExtractedFigure[] = [];
          for (const box of mergedBoxes) {
            const cropped = cropCanvasRegion(
              pageCanvas,
              box,
              renderScale,
              box.kind === 'equation' ? 10 : 6
            );
            if (cropped) {
              extracted.push({
                pageNumber: p,
                pdfTopY: box.pdfTopY,
                kind: box.kind,
                label: box.label,
                imageDataUrl: cropped.dataUrl,
                imageWidth: cropped.width,
                imageHeight: cropped.height,
              });
            }
          }

          if (extracted.length > 0) {
            extracted.sort((a, b) => b.pdfTopY - a.pdfTopY);
            figuresByPage.set(p, extracted);
          }
        }
      } catch {
        // Leave text extraction intact if canvas rendering is blocked.
      }
    }

    // Detect scanned / image-only PDF page and run OCR automatically
    const pageWordCount = pageLines.reduce(
      (sum, l) => sum + l.text.split(/\s+/).filter(Boolean).length,
      0
    );
    const needsOcr = pageWordCount < 12 && typeof document !== 'undefined';

    if (needsOcr) {
      try {
        onProgress?.(p, totalPages, `Scanning page ${p} (OCR)…`);
        const maxSide = Math.max(viewport.width, viewport.height);
        const ocrScale = Math.min(2.2, Math.max(1.5, 2100 / Math.max(1, maxSide)));
        const ocrVp = page.getViewport({ scale: ocrScale });
        const scanCanvas = document.createElement('canvas');
        scanCanvas.width = Math.ceil(ocrVp.width);
        scanCanvas.height = Math.ceil(ocrVp.height);
        const sCtx = scanCanvas.getContext('2d');

        if (sCtx) {
          sCtx.fillStyle = '#FFFFFF';
          sCtx.fillRect(0, 0, scanCanvas.width, scanCanvas.height);
          await page.render({ canvas: scanCanvas, canvasContext: sCtx, viewport: ocrVp }).promise;

          if (!ocrSession) {
            ocrSession = await createOcrSession((stage) => {
              onProgress?.(p, totalPages, stage);
            });
          }

          const prepared = prepareCanvasForOcr(scanCanvas, 2200);
          const ocrResult = await ocrSession.recognize(prepared, () => {
            onProgress?.(p, totalPages, `Scanning page ${p} (OCR)…`);
          });
          const ocrWordCount = ocrResult.text.split(/\s+/).filter(Boolean).length;

          if (ocrWordCount >= 4) {
            ocrTextByPage.set(p, ocrResult.text);
            // When OCR recovers real text on a full-page scan, drop duplicate full-page background figure
            const existingFigs = figuresByPage.get(p);
            if (existingFigs && existingFigs.length > 0 && ocrWordCount >= 12) {
              const filteredFigs = existingFigs.filter((f) => {
                const area = (f.imageWidth * f.imageHeight) / Math.max(1, scanCanvas.width * scanCanvas.height);
                return area < 0.72;
              });
              figuresByPage.set(p, filteredFigs);
            }
          } else if (!figuresByPage.has(p) || (figuresByPage.get(p)?.length ?? 0) === 0) {
            // Preserve the scanned page image when it contains diagrams, handwriting, or equations
            figuresByPage.set(p, [
              {
                pageNumber: p,
                pdfTopY: viewport.height,
                kind: 'image',
                label: `Scanned page ${p}`,
                imageDataUrl: scanCanvas.toDataURL('image/png'),
                imageWidth: scanCanvas.width,
                imageHeight: scanCanvas.height,
              },
            ]);
          }
        }
      } catch {
        // Leave any extracted text or image figures intact if OCR fails
      }
    }

    allLines.push(...pageLines);
  }
  } finally {
    if (ocrSession) {
      await ocrSession.dispose();
    }
  }

  // Filter repetitive running headers/footers & standalone page numbers on multi-page PDFs
  const repeatThreshold = Math.max(3, Math.floor(totalPages * 0.45));
  const filteredLines = allLines.filter((line) => {
    if (totalPages >= 2 && line.isTopOrBottomEdge) {
      if (isLikelyPageNumberOnly(line.text)) return false;
      const key = line.text.toLowerCase().replace(/\d+/g, '#');
      if ((edgeLineFrequency.get(key) ?? 0) >= repeatThreshold) return false;
    }
    return true;
  });

  allHeights.sort((a, b) => a - b);
  const medianHeight =
    allHeights.length > 0 ? allHeights[Math.floor(allHeights.length * 0.5)] : 11;

  const xCoords = filteredLines
    .filter((l) => l.text.length >= 25)
    .map((l) => l.x)
    .sort((a, b) => a - b);
  const baseLeftX = xCoords.length > 0 ? xCoords[Math.floor(xCoords.length * 0.15)] : 0;

  // Reconstruct blocks page by page, interleaving cropped images & equations in exact reading order
  const blocks: TextBlock[] = [];
  let blockCounter = 0;
  let imageCount = 0;
  let equationCount = 0;

  let currentParaLines: string[] = [];
  let currentParaPage = 1;

  const flushParagraph = () => {
    if (currentParaLines.length === 0) return;
    const joined = joinBrokenLines(currentParaLines);
    currentParaLines = [];
    if (!joined) return;
    const isQuote =
      joined.length > 20 &&
      joined.length < 360 &&
      ((joined.startsWith('“') && joined.endsWith('”')) ||
        (joined.startsWith('"') && joined.endsWith('"')));
    blocks.push({
      id: `b-${++blockCounter}`,
      type: isQuote ? 'quote' : 'paragraph',
      text: joined,
      sourcePage: currentParaPage,
    });
  };

  const pushFigure = (fig: ExtractedFigure) => {
    flushParagraph();
    if (fig.kind === 'equation') equationCount += 1;
    else imageCount += 1;
    blocks.push({
      id: `fig-${++blockCounter}`,
      type: 'figure',
      text: fig.label,
      sourcePage: fig.pageNumber,
      imageDataUrl: fig.imageDataUrl,
      imageWidth: fig.imageWidth,
      imageHeight: fig.imageHeight,
      figureKind: fig.kind,
    });
  };

  for (let p = 1; p <= totalPages; p++) {
    const ocrPageText = ocrTextByPage.get(p);
    const pendingFigs = [...(figuresByPage.get(p) ?? [])];

    if (ocrPageText) {
      flushParagraph();
      const ocrParas = ocrPageText
        .replace(/\r\n/g, '\n')
        .split(/\n{2,}/)
        .map((chunk) => joinBrokenLines(chunk.split('\n')))
        .filter(Boolean);
      for (const para of ocrParas) {
        const isShortHeading =
          para.length <= 70 &&
          !/[.!?;:,]$/.test(para) &&
          (/^((chapter|part|section|book)\s+[\divxlcdm]+)/i.test(para) ||
            (para === para.toUpperCase() && /[A-Z]{3,}/.test(para)));
        blocks.push({
          id: `ocr-${++blockCounter}`,
          type: isShortHeading ? 'heading' : 'paragraph',
          text: para,
          sourcePage: p,
        });
      }
      for (const fig of pendingFigs) {
        pushFigure(fig);
      }
      continue;
    }

    const pageTextLines = filteredLines.filter((l) => l.pageNumber === p);
    let figIdx = 0;

    for (let i = 0; i < pageTextLines.length; i++) {
      const line = pageTextLines[i];
      const prev = i > 0 ? pageTextLines[i - 1] : null;

      // Insert any figures positioned above this text line
      while (figIdx < pendingFigs.length && pendingFigs[figIdx].pdfTopY >= line.y + line.height * 0.4) {
        pushFigure(pendingFigs[figIdx]);
        figIdx += 1;
      }

      // If this exact line was already cropped as a crisp equation image, avoid duplicating raw garbled math glyphs
      const eqKey = `${p}:${Math.round(line.y)}:${line.text}`;
      if (equationLineKeys.has(eqKey) && pendingFigs.length > 0) {
        flushParagraph();
        continue;
      }

      const headingKind = classifyHeading(line.text, line.height, medianHeight, line.isBold);

      if (headingKind === 'heading' || headingKind === 'subheading') {
        flushParagraph();
        const lastBlock = blocks[blocks.length - 1];
        if (
          lastBlock &&
          lastBlock.type === headingKind &&
          lastBlock.sourcePage === line.pageNumber &&
          prev &&
          Math.abs(prev.y - line.y) < line.height * 1.9 &&
          lastBlock.text.length + line.text.length < 110
        ) {
          lastBlock.text = normalizeWhitespace(`${lastBlock.text} ${line.text}`);
        } else {
          blocks.push({
            id: `b-${++blockCounter}`,
            type: headingKind,
            text: line.text,
            sourcePage: line.pageNumber,
          });
        }
        continue;
      }

      if (currentParaLines.length === 0) {
        currentParaLines.push(line.text);
        currentParaPage = line.pageNumber;
        continue;
      }

      const verticalGap = prev ? Math.abs(prev.y - line.y) : 0;
      const isLargeGap = verticalGap > medianHeight * 1.72;
      const isIndentedNewStart =
        line.x > baseLeftX + medianHeight * 0.9 &&
        prev &&
        /[.!?:"”’)]$/.test(prev.text);
      const prevLooksCompleteShortLine =
        prev &&
        prev.text.length < 52 &&
        /[.!?:]$/.test(prev.text) &&
        /^[A-Z“"]/.test(line.text);

      if (isLargeGap || isIndentedNewStart || prevLooksCompleteShortLine) {
        flushParagraph();
        currentParaPage = line.pageNumber;
      }

      currentParaLines.push(line.text);
    }

    // Flush remaining figures positioned at the bottom of this page
    while (figIdx < pendingFigs.length) {
      pushFigure(pendingFigs[figIdx]);
      figIdx += 1;
    }

    // Split paragraph across page boundary only if it ends cleanly
    if (currentParaLines.length > 0) {
      const lastLine = currentParaLines[currentParaLines.length - 1];
      if (/[.!?:”"']$/.test(lastLine)) {
        flushParagraph();
      }
    }
  }
  flushParagraph();

  const totalWords = blocks
    .filter((b) => b.type !== 'figure')
    .reduce((sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length, 0);
  if (totalWords < 3 && imageCount === 0 && equationCount === 0) {
    throw new Error('No readable text, images, or equations were found in this PDF.');
  }

  const firstHeading = blocks.find((b) => b.type === 'heading');
  const resolvedTitle =
    pdfTitle && pdfTitle.toLowerCase() !== 'untitled' && !/\.pdf$/i.test(pdfTitle)
      ? pdfTitle
      : firstHeading && firstHeading.text.length <= 80 && !/^chapter\s+1\b/i.test(firstHeading.text)
        ? firstHeading.text
        : makeTitleFromFileName(file.name);

  return {
    id: `doc-${Date.now()}`,
    title: resolvedTitle,
    author: pdfAuthor,
    fileName: file.name,
    fileSizeBytes: file.size,
    sourcePageCount: totalPages,
    extractedAt: new Date().toISOString(),
    isSample: false,
    imageCount,
    equationCount,
    blocks,
  };
}

/**
 * Serializes structured blocks to editable plain/markdown-light text for the Text Editor.
 * Cropped figures/equations persist as [[figure:id]] markers so editing text keeps them intact.
 */
export function blocksToEditableText(blocks: TextBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === 'heading') return `# ${block.text}`;
      if (block.type === 'subheading') return `## ${block.text}`;
      if (block.type === 'quote') return `> ${block.text}`;
      if (block.type === 'divider') return '---';
      if (block.type === 'figure') return `[[figure:${block.id}]]`;
      return block.text;
    })
    .join('\n\n');
}

/**
 * Parses edited text back into structured TextBlock[] while preserving any referenced figure blocks.
 */
export function editableTextToBlocks(raw: string, existingBlocks: TextBlock[] = []): TextBlock[] {
  const figureMap = new Map<string, TextBlock>();
  for (const b of existingBlocks) {
    if (b.type === 'figure') figureMap.set(b.id, b);
  }

  const chunks = raw.replace(/\r\n/g, '\n').split(/\n\s*\n+/);
  const blocks: TextBlock[] = [];
  let idx = 0;

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;

    const figMatch = trimmed.match(/^\[\[figure:([^\]]+)\]\]$/);
    if (figMatch) {
      const existing = figureMap.get(figMatch[1]);
      if (existing) {
        blocks.push(existing);
      }
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push({ id: `e-${++idx}`, type: 'divider', text: '' });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({
        id: `e-${++idx}`,
        type: 'subheading',
        text: normalizeWhitespace(trimmed.slice(3)),
      });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({
        id: `e-${++idx}`,
        type: 'heading',
        text: normalizeWhitespace(trimmed.slice(2)),
      });
    } else if (trimmed.startsWith('> ')) {
      blocks.push({
        id: `e-${++idx}`,
        type: 'quote',
        text: normalizeWhitespace(trimmed.slice(2).replace(/\n>\s*/g, ' ')),
      });
    } else {
      const lines = trimmed.split('\n');
      blocks.push({
        id: `e-${++idx}`,
        type: 'paragraph',
        text: joinBrokenLines(lines),
      });
    }
  }

  return blocks;
}

export function countDocumentStats(blocks: TextBlock[]) {
  let words = 0;
  let characters = 0;
  let headings = 0;
  let figures = 0;

  for (const block of blocks) {
    if (block.type === 'divider') continue;
    if (block.type === 'figure') {
      figures += 1;
      continue;
    }
    const t = block.text.trim();
    if (!t) continue;
    words += t.split(/\s+/).length;
    characters += t.length;
    if (block.type === 'heading') headings += 1;
  }

  const readMinutes = Math.max(1, Math.round(words / 235));
  return { words, characters, headings, figures, readMinutes };
}
