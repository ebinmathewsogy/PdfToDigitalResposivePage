import type { ParsedDocument, TextBlock, TextBlockType } from '@/src/types/document';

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
  text: string;
  height: number;
  isBold: boolean;
  pageNumber: number;
  isTopOrBottomEdge: boolean;
}

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\u00A0/g, ' ')
    .replace(/\u00AD/g, '') // soft hyphen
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
    // Rejoin words split across lines with trailing hyphen (e.g., "architec-" + "ture")
    if (/[a-zA-Z]-$/.test(result) && /^[a-z]/.test(part)) {
      result = result.slice(0, -1) + part;
    } else {
      result += ' ' + part;
    }
  }
  return normalizeWhitespace(result);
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

/**
 * Extracts clean, reflowed digital text blocks directly inside the browser
 * from an uploaded PDF file.
 */
export async function extractPdfToDocument(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void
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
    // Metadata is optional; fall back to filename / inferred heading.
  }

  const allLines: TextLine[] = [];
  const allHeights: number[] = [];
  const edgeLineFrequency = new Map<string, number>();

  for (let p = 1; p <= totalPages; p++) {
    onProgress?.(p, totalPages);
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
      const tol = Math.max(item.height, prevLine[0].height) * 0.48;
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
        prevEndX = item.x + (item.width || 0);
        if (piece.trim().length > 0) {
          maxHeight = Math.max(maxHeight, item.height);
          const styleFamily = styles[item.fontName]?.fontFamily ?? '';
          const isBoldItem = /bold|black|heavy|semibold|demi|medi/i.test(
            `${item.fontName} ${styleFamily}`
          );
          if (isBoldItem) boldWeightCount += piece.trim().length;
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
        text: cleaned,
        height: avgHeight,
        isBold: nonSpaceCount > 0 && boldWeightCount / nonSpaceCount > 0.6,
        pageNumber: p,
        isTopOrBottomEdge: isEdge,
      });

      if (cleaned.length >= 25) {
        allHeights.push(avgHeight);
      }
    }

    allLines.push(...pageLines);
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

  // Compute median body font height
  allHeights.sort((a, b) => a - b);
  const medianHeight =
    allHeights.length > 0 ? allHeights[Math.floor(allHeights.length * 0.5)] : 11;

  // Compute typical left margin X (helps detect indented paragraphs)
  const xCoords = filteredLines
    .filter((l) => l.text.length >= 25)
    .map((l) => l.x)
    .sort((a, b) => a - b);
  const baseLeftX = xCoords.length > 0 ? xCoords[Math.floor(xCoords.length * 0.15)] : 0;

  // Reconstruct blocks from ordered lines
  const blocks: TextBlock[] = [];
  let currentParaLines: string[] = [];
  let currentParaPage = 1;
  let blockCounter = 0;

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

  for (let i = 0; i < filteredLines.length; i++) {
    const line = filteredLines[i];
    const prev = i > 0 ? filteredLines[i - 1] : null;
    const samePage = prev ? prev.pageNumber === line.pageNumber : true;

    const headingKind = classifyHeading(line.text, line.height, medianHeight, line.isBold);

    if (headingKind === 'heading' || headingKind === 'subheading') {
      flushParagraph();
      // Merge consecutive large heading lines (e.g. two-line chapter title)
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

    const verticalGap = prev && samePage ? Math.abs(prev.y - line.y) : 0;
    const isLargeGap = samePage && verticalGap > medianHeight * 1.72;
    const isIndentedNewStart =
      samePage &&
      line.x > baseLeftX + medianHeight * 0.9 &&
      prev &&
      /[.!?:"”’)]$/.test(prev.text);
    const prevLooksCompleteShortLine =
      samePage &&
      prev &&
      prev.text.length < 52 &&
      /[.!?:]$/.test(prev.text) &&
      /^[A-Z“"]/.test(line.text);

    // Across page breaks, only split if previous page ended with terminal punctuation
    const pageBreakSplit =
      !samePage && prev ? /[.!?:”"']$/.test(prev.text) : false;

    if (isLargeGap || isIndentedNewStart || prevLooksCompleteShortLine || pageBreakSplit) {
      flushParagraph();
      currentParaPage = line.pageNumber;
    }

    currentParaLines.push(line.text);
  }
  flushParagraph();

  // If PDF yielded no extractable text (likely scanned image PDF), return clear error
  const totalWords = blocks.reduce(
    (sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length,
    0
  );
  if (totalWords < 3) {
    throw new Error(
      'No selectable text was found in this PDF. It appears to be a scanned image document without an embedded text layer.'
    );
  }

  // Choose clean book title: PDF metadata title, or first heading, or filename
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
    blocks,
  };
}

/**
 * Serializes structured blocks to editable plain/markdown-light text for the Text Editor.
 * Headings use "# ", subheadings use "## ", quotes use "> ".
 */
export function blocksToEditableText(blocks: TextBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === 'heading') return `# ${block.text}`;
      if (block.type === 'subheading') return `## ${block.text}`;
      if (block.type === 'quote') return `> ${block.text}`;
      if (block.type === 'divider') return '---';
      return block.text;
    })
    .join('\n\n');
}

/**
 * Parses edited text back into structured TextBlock[] so edits appear live in the book reader & PDF exports.
 */
export function editableTextToBlocks(raw: string): TextBlock[] {
  const chunks = raw.replace(/\r\n/g, '\n').split(/\n\s*\n+/);
  const blocks: TextBlock[] = [];
  let idx = 0;

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;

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

  for (const block of blocks) {
    if (block.type === 'divider') continue;
    const t = block.text.trim();
    if (!t) continue;
    words += t.split(/\s+/).length;
    characters += t.length;
    if (block.type === 'heading') headings += 1;
  }

  const readMinutes = Math.max(1, Math.round(words / 235));
  return { words, characters, headings, readMinutes };
}
