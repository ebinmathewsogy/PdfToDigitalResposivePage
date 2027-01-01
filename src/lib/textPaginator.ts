import {
  DEVICE_FORMATS,
  FONT_SCALE_FACTORS,
  MARGIN_SCALE_FACTORS,
} from '@/src/lib/deviceFormats';
import type {
  BookFontFamily,
  BookSettings,
  ChapterEntry,
  PageLine,
  ParsedDocument,
  ReflowedPage,
  TextBlock,
} from '@/src/types/document';

let measureCanvas: HTMLCanvasElement | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
  }
  return measureCanvas.getContext('2d');
}

function measureStringWidth(text: string, fontCss: string, fontSizePx: number): number {
  const ctx = getMeasureContext();
  if (!ctx) {
    // Fallback heuristic if canvas unavailable
    return text.length * fontSizePx * 0.52;
  }
  ctx.font = fontCss;
  return ctx.measureText(text).width;
}

function wrapTextToLines(text: string, maxWidthPx: number, fontCss: string, fontSizePx: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';
  const safeMax = Math.max(60, maxWidthPx);

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (measureStringWidth(candidate, fontCss, fontSizePx) <= safeMax) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      current = '';
    }

    // Handle exceptionally long single tokens (e.g. URLs)
    if (measureStringWidth(word, fontCss, fontSizePx) > safeMax) {
      let chunk = '';
      for (const ch of word) {
        if (measureStringWidth(chunk + ch, fontCss, fontSizePx) > safeMax && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines;
}

function buildCanvasFont(
  family: BookFontFamily,
  weight: number,
  sizePx: number,
  italic = false
): string {
  const familyStack =
    family === 'serif'
      ? '"Source Serif 4", Georgia, "Times New Roman", serif'
      : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  return `${italic ? 'italic ' : ''}${weight} ${sizePx}px ${familyStack}`;
}

export interface PaginationResult {
  pages: ReflowedPage[];
  chapters: ChapterEntry[];
  contentHeightPx: number;
  contentWidthPx: number;
  pageWidthPx: number;
  pageHeightPx: number;
  paddingPx: { top: number; right: number; bottom: number; left: number };
}

/**
 * Deterministically reflows and paginates a ParsedDocument into discrete book pages
 * tailored to the selected device size (Phone, Tablet, Laptop, Mac) or exact fullscreen viewport.
 */
export function paginateDocument(
  doc: ParsedDocument,
  settings: BookSettings,
  overridePageSize?: { widthPx: number; heightPx: number }
): PaginationResult {
  const spec = DEVICE_FORMATS[settings.formatId];
  const fontScale = FONT_SCALE_FACTORS[settings.fontScale].factor;
  const marginScale = MARGIN_SCALE_FACTORS[settings.marginScale].factor;

  const pageWidthPx = overridePageSize
    ? Math.max(240, Math.round(overridePageSize.widthPx))
    : spec.pageWidthPx;
  const pageHeightPx = overridePageSize
    ? Math.max(280, Math.round(overridePageSize.heightPx))
    : spec.pageHeightPx;

  let paddingPx = {
    top: Math.round(spec.basePaddingPx.top * (0.85 + (marginScale - 1) * 0.55)),
    right: Math.round(spec.basePaddingPx.right * marginScale),
    bottom: Math.round(spec.basePaddingPx.bottom * (0.85 + (marginScale - 1) * 0.55)),
    left: Math.round(spec.basePaddingPx.left * marginScale),
  };

  if (overridePageSize) {
    // Keep reading lines comfortable on wide screens while the page itself fills 100% of the device screen
    const targetMeasure = Math.min(pageWidthPx - 40, Math.max(540, Math.round(spec.baseReaderFontPx * fontScale * 44)));
    const sidePad =
      pageWidthPx > 760
        ? Math.max(Math.round(spec.basePaddingPx.left * marginScale), Math.round((pageWidthPx - targetMeasure) / 2))
        : Math.max(18, Math.round(pageWidthPx * 0.065 * marginScale));
    const vertPad =
      pageHeightPx < 560
        ? Math.max(22, Math.round(pageHeightPx * 0.05))
        : Math.max(28, Math.round(spec.basePaddingPx.top * (0.82 + (marginScale - 1) * 0.45)));
    paddingPx = {
      top: vertPad,
      right: sidePad,
      bottom: vertPad,
      left: sidePad,
    };
  }

  // Slight width safety cushion (-3px) ensures zero subpixel right/bottom overflow across browsers
  const contentWidthPx = Math.max(120, pageWidthPx - paddingPx.left - paddingPx.right - 3);
  const contentHeightPx = Math.max(120, pageHeightPx - paddingPx.top - paddingPx.bottom);

  const bodyFontSize = Math.round(spec.baseReaderFontPx * fontScale * 10) / 10;
  const bodyLineHeight = Math.round(bodyFontSize * (spec.id === 'phone' ? 1.56 : 1.62) * 10) / 10;

  const headingFontSize = Math.round(bodyFontSize * (spec.id === 'phone' ? 1.38 : 1.48) * 10) / 10;
  const headingLineHeight = Math.round(headingFontSize * 1.24 * 10) / 10;

  const subFontSize = Math.round(bodyFontSize * 1.15 * 10) / 10;
  const subLineHeight = Math.round(subFontSize * 1.32 * 10) / 10;

  const quoteFontSize = Math.round(bodyFontSize * 1.02 * 10) / 10;
  const quoteLineHeight = Math.round(quoteFontSize * 1.58 * 10) / 10;
  const quoteWidthPx = Math.max(100, contentWidthPx - 28);

  const pages: ReflowedPage[] = [];
  const chapters: ChapterEntry[] = [];

  if (settings.includeCoverPage) {
    const firstPara = doc.blocks.find((b) => b.type === 'paragraph');
    const excerpt = firstPara
      ? firstPara.text.length > 150
        ? `${firstPara.text.slice(0, 148).trim()}…`
        : firstPara.text
      : '';
    pages.push({
      pageNumber: 1,
      kind: 'cover',
      runningSection: doc.title,
      lines: [],
      coverTitle: doc.title,
      coverAuthor: doc.author,
      coverMeta: `${spec.label} Edition · ${spec.widthMm} × ${spec.heightMm} mm`,
      coverExcerpt: excerpt,
    });
  }

  let currentSection = doc.title;
  let currentLines: PageLine[] = [];
  let usedHeight = 0;
  let firstHeadingOnPage: string | undefined;

  const commitPage = () => {
    pages.push({
      pageNumber: pages.length + 1,
      kind: 'content',
      runningSection: currentSection,
      lines: currentLines,
      firstHeadingTitle: firstHeadingOnPage,
    });
    currentLines = [];
    usedHeight = 0;
    firstHeadingOnPage = undefined;
  };

  const blocks: TextBlock[] = doc.blocks;
  for (let bi = 0; bi < blocks.length; bi++) {
    const block = blocks[bi];

    if (block.type === 'figure' && block.imageDataUrl) {
      const natW = block.imageWidth || 300;
      const natH = block.imageHeight || 160;
      const aspect = natW / Math.max(1, natH);
      const isEq = block.figureKind === 'equation';
      const maxFigW = isEq ? Math.min(contentWidthPx, Math.round(contentWidthPx * 0.96)) : contentWidthPx;
      const maxFigH = isEq
        ? Math.min(Math.round(contentHeightPx * 0.34), Math.round(natH * 0.55))
        : Math.round(contentHeightPx * 0.62);

      let drawW = Math.min(maxFigW, isEq ? Math.max(140, Math.round(natW * 0.55)) : maxFigW);
      let drawH = Math.round(drawW / Math.max(0.15, aspect));
      if (drawH > maxFigH) {
        drawH = Math.max(28, maxFigH);
        drawW = Math.min(maxFigW, Math.round(drawH * aspect));
      }

      const spaceBefore = currentLines.length > 0 ? 12 : 4;
      const totalNeeded = spaceBefore + drawH + 8;

      if (currentLines.length > 0 && usedHeight + totalNeeded > contentHeightPx) {
        commitPage();
      }

      currentLines.push({
        id: `${block.id}-fig`,
        blockId: block.id,
        blockType: 'figure',
        text: block.text,
        isFirstLineOfBlock: true,
        isLastLineOfBlock: true,
        spaceBeforePx: currentLines.length === 0 ? 4 : 12,
        fontSizePx: bodyFontSize,
        lineHeightPx: drawH,
        imageDataUrl: block.imageDataUrl,
        imageWidthPx: drawW,
        imageHeightPx: drawH,
        figureKind: block.figureKind,
      });
      usedHeight += (currentLines.length === 1 ? 4 : 12) + drawH + 8;
      continue;
    }

    if (block.type === 'divider') {
      const dividerHeight = 22;
      if (currentLines.length > 0 && usedHeight + dividerHeight <= contentHeightPx) {
        currentLines.push({
          id: `${block.id}-div`,
          blockId: block.id,
          blockType: 'divider',
          text: '',
          isFirstLineOfBlock: true,
          isLastLineOfBlock: true,
          spaceBeforePx: 10,
          fontSizePx: bodyFontSize,
          lineHeightPx: 12,
        });
        usedHeight += dividerHeight;
      }
      continue;
    }

    let fontCss = buildCanvasFont(settings.fontFamily, 400, bodyFontSize, false);
    let fontSizePx = bodyFontSize;
    let lineHeightPx = bodyLineHeight;
    let wrapWidth = contentWidthPx;
    let spaceBeforeBlock = currentLines.length === 0 ? 0 : Math.round(bodyFontSize * 0.68);
    let spaceAfterHeading = 0;

    if (block.type === 'heading') {
      fontCss = buildCanvasFont(settings.fontFamily, 600, headingFontSize, false);
      fontSizePx = headingFontSize;
      lineHeightPx = headingLineHeight;
      spaceBeforeBlock = currentLines.length === 0 ? 4 : Math.round(headingFontSize * 1.12);
      spaceAfterHeading = Math.round(bodyFontSize * 0.55);
    } else if (block.type === 'subheading') {
      fontCss = buildCanvasFont(settings.fontFamily, 600, subFontSize, false);
      fontSizePx = subFontSize;
      lineHeightPx = subLineHeight;
      spaceBeforeBlock = currentLines.length === 0 ? 2 : Math.round(subFontSize * 1.0);
      spaceAfterHeading = Math.round(bodyFontSize * 0.35);
    } else if (block.type === 'quote') {
      fontCss = buildCanvasFont(settings.fontFamily, 400, quoteFontSize, true);
      fontSizePx = quoteFontSize;
      lineHeightPx = quoteLineHeight;
      wrapWidth = quoteWidthPx;
      spaceBeforeBlock = currentLines.length === 0 ? 2 : Math.round(bodyFontSize * 0.95);
    }

    const wrappedLines = wrapTextToLines(block.text, wrapWidth, fontCss, fontSizePx);
    if (wrappedLines.length === 0) continue;

    // Avoid orphaned headings: require space for heading + at least ~2 lines of following prose
    if (block.type === 'heading' || block.type === 'subheading') {
      const headingBlockHeight =
        spaceBeforeBlock + wrappedLines.length * lineHeightPx + spaceAfterHeading;
      const keepWithNext = bodyLineHeight * 2.1;

      if (
        currentLines.length > 0 &&
        usedHeight + headingBlockHeight + keepWithNext > contentHeightPx
      ) {
        commitPage();
        spaceBeforeBlock = block.type === 'heading' ? 4 : 2;
      }

      if (block.type === 'heading') {
        currentSection = block.text;
        chapters.push({
          title: block.text,
          pageNumber: pages.length + 1,
        });
        if (!firstHeadingOnPage) {
          firstHeadingOnPage = block.text;
        }
      }
    }

    // Track spacing after a heading
    const prevBlock = bi > 0 ? blocks[bi - 1] : null;
    if (
      (block.type === 'paragraph' || block.type === 'quote') &&
      currentLines.length > 0 &&
      (prevBlock?.type === 'heading' || prevBlock?.type === 'subheading')
    ) {
      spaceBeforeBlock = Math.round(
        prevBlock.type === 'heading' ? bodyFontSize * 0.55 : bodyFontSize * 0.32
      );
    }

    for (let li = 0; li < wrappedLines.length; li++) {
      const isFirstLine = li === 0;
      const isLastLine = li === wrappedLines.length - 1;
      const spaceBefore = isFirstLine && currentLines.length > 0 ? spaceBeforeBlock : 0;
      const lineTotalHeight = spaceBefore + lineHeightPx;

      if (currentLines.length > 0 && usedHeight + lineTotalHeight > contentHeightPx) {
        commitPage();
      }

      const effectiveSpaceBefore =
        currentLines.length === 0 ? 0 : isFirstLine ? spaceBeforeBlock : 0;

      currentLines.push({
        id: `${block.id}-l${li}`,
        blockId: block.id,
        blockType: block.type,
        text: wrappedLines[li],
        isFirstLineOfBlock: isFirstLine,
        isLastLineOfBlock: isLastLine,
        spaceBeforePx: effectiveSpaceBefore,
        fontSizePx,
        lineHeightPx,
        isSectionStart: isFirstLine && block.type === 'heading',
      });
      usedHeight += effectiveSpaceBefore + lineHeightPx;
    }

    // Subtle trailing cushion after quotes so following paragraph breathes nicely
    if (block.type === 'quote' && currentLines.length > 0) {
      usedHeight += Math.round(bodyFontSize * 0.4);
    }
  }

  if (currentLines.length > 0 || pages.length === 0) {
    commitPage();
  }

  return {
    pages,
    chapters,
    contentHeightPx,
    contentWidthPx,
    pageWidthPx,
    pageHeightPx,
    paddingPx,
  };
}
