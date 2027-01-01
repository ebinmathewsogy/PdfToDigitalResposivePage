import { extractPdfToDocument } from '@/src/lib/pdfExtractor';
import type { ParsedDocument, TextBlock } from '@/src/types/document';

export type SupportedDocKind = 'pdf' | 'word' | 'text';

export interface ExtractProgress {
  current: number;
  total: number;
  stage?: string;
}

export const ACCEPT_DOCUMENT_TYPES = [
  '.pdf',
  '.doc',
  '.docx',
  '.rtf',
  '.txt',
  '.md',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/rtf',
  'text/rtf',
  'text/plain',
  'text/markdown',
].join(',');

export function classifyDocumentFile(file: File): SupportedDocKind | null {
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();

  if (type === 'application/pdf' || name.endsWith('.pdf')) {
    return 'pdf';
  }

  if (
    name.endsWith('.docx') ||
    name.endsWith('.doc') ||
    name.endsWith('.rtf') ||
    type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    type === 'application/msword' ||
    type === 'application/rtf' ||
    type === 'text/rtf'
  ) {
    return 'word';
  }

  if (
    type === 'text/plain' ||
    type === 'text/markdown' ||
    name.endsWith('.txt') ||
    name.endsWith('.md')
  ) {
    return 'text';
  }

  return null;
}

export function isSupportedDocumentFile(file: File): boolean {
  return classifyDocumentFile(file) !== null;
}

export function describeDocumentKind(file: File): string {
  const kind = classifyDocumentFile(file);
  if (kind === 'pdf') return 'PDF';
  if (kind === 'word') return file.name.toLowerCase().endsWith('.rtf') ? 'RTF Document' : 'Word Document';
  if (kind === 'text') return 'Text Document';
  return 'Document';
}

function makeTitle(fileName: string): string {
  const clean = fileName
    .replace(/\.(pdf|docx?|rtf|txt|md)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Untitled Book';
  return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function normalizeText(input: string): string {
  return input
    .replace(/\u00A0/g, ' ')
    .replace(/\u00AD/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function plainTextToBlocks(rawText: string, sourcePage = 1, prefix = 't'): TextBlock[] {
  const blocks: TextBlock[] = [];
  let idx = 0;
  const paragraphs = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(/\n{2,}/);

  for (const para of paragraphs) {
    const lines = para
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    // Join hyphenated breaks cleanly inside each paragraph
    let joined = '';
    for (const line of lines) {
      if (!joined) {
        joined = line;
      } else if (/[a-zA-Z]-$/.test(joined) && /^[a-z]/.test(line)) {
        joined = joined.slice(0, -1) + line;
      } else {
        joined += ' ' + line;
      }
    }
    const clean = normalizeText(joined);
    if (!clean) continue;

    if (/^---+$/.test(clean)) {
      blocks.push({ id: `${prefix}-${++idx}`, type: 'divider', text: '', sourcePage });
    } else if (clean.startsWith('# ')) {
      blocks.push({ id: `${prefix}-${++idx}`, type: 'heading', text: normalizeText(clean.slice(2)), sourcePage });
    } else if (clean.startsWith('## ')) {
      blocks.push({ id: `${prefix}-${++idx}`, type: 'subheading', text: normalizeText(clean.slice(3)), sourcePage });
    } else if (clean.startsWith('> ')) {
      blocks.push({ id: `${prefix}-${++idx}`, type: 'quote', text: normalizeText(clean.slice(2)), sourcePage });
    } else if (
      clean.length <= 72 &&
      !/[.!?;:,]$/.test(clean) &&
      lines.length === 1 &&
      (/^((chapter|part|section|book)\s+[\divxlcdm]+)/i.test(clean) ||
        (clean === clean.toUpperCase() && /[A-Z]{3,}/.test(clean)))
    ) {
      blocks.push({ id: `${prefix}-${++idx}`, type: 'heading', text: clean, sourcePage });
    } else {
      blocks.push({ id: `${prefix}-${++idx}`, type: 'paragraph', text: clean, sourcePage });
    }
  }

  return blocks;
}

function measureImageDataUrl(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 600,
        height: img.naturalHeight || img.height || 400,
      });
    };
    img.onerror = () => resolve({ width: 600, height: 400 });
    img.src = dataUrl;
  });
}

function stripRtfToText(rtf: string): string {
  // Remove embedded groups such as font tables, color tables, stylesheets, metadata
  let text = rtf
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|header|footer|object)[^}]*(?:\{[^}]*\}[^}]*)*\}/gi, ' ')
    .replace(/\\par\b\s?/gi, '\n\n')
    .replace(/\\line\b\s?/gi, '\n')
    .replace(/\\tab\b\s?/gi, ' ')
    .replace(/\\'([0-9a-f]{2})/gi, (_, hex: string) => {
      try {
        return String.fromCharCode(parseInt(hex, 16));
      } catch {
        return '';
      }
    })
    .replace(/\\u(-?\d+)\??/g, (_, code: string) => {
      const n = parseInt(code, 10);
      const charCode = n < 0 ? 65536 + n : n;
      return String.fromCharCode(charCode);
    })
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '');

  return text
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Best-effort readable text extractor for legacy binary Word 97–2003 (.doc) files.
 */
function extractLegacyDocText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);

  // Extract UTF-16LE printable sequences (common in Word 97-2003 pieces)
  const utf16Runs: string[] = [];
  let cur16 = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (
      (code >= 32 && code <= 126) ||
      code === 10 ||
      code === 13 ||
      (code >= 0x00a0 && code <= 0x024f) ||
      code === 0x2013 ||
      code === 0x2014 ||
      code === 0x2018 ||
      code === 0x2019 ||
      code === 0x201c ||
      code === 0x201d
    ) {
      cur16 += String.fromCharCode(code);
    } else {
      if (cur16.trim().length >= 24 && /[A-Za-z]{3,}\s+[A-Za-z]{2,}/.test(cur16)) {
        utf16Runs.push(cur16.replace(/\r/g, '\n').trim());
      }
      cur16 = '';
    }
  }
  if (cur16.trim().length >= 24 && /[A-Za-z]{3,}\s+[A-Za-z]{2,}/.test(cur16)) {
    utf16Runs.push(cur16.replace(/\r/g, '\n').trim());
  }

  // Also scan ASCII runs as a fallback
  const asciiRuns: string[] = [];
  let cur = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
      cur += String.fromCharCode(b);
    } else {
      if (cur.trim().length >= 28 && /[A-Za-z]{3,}\s+[A-Za-z]{2,}/.test(cur)) {
        const cleaned = cur.replace(/\r/g, '\n').trim();
        if (!/^(Microsoft Word|Normal\.dot|Root Entry|WordDocument|SummaryInformation|CompObj|Times New Roman|Calibri|Arial)/i.test(cleaned)) {
          asciiRuns.push(cleaned);
        }
      }
      cur = '';
    }
  }

  const chosen = utf16Runs.join('\n\n').length >= asciiRuns.join('\n\n').length ? utf16Runs : asciiRuns;
  // Filter out common Word metadata trailers
  const filtered = chosen.filter(
    (run) =>
      !/^[A-Z0-9._\-\/\\: ]{20,}$/.test(run) &&
      !/Root Entry|WordDocument|DocumentSummaryInformation|Microsoft Office Word/i.test(run)
  );

  return filtered.join('\n\n').trim();
}

async function extractDocxHtmlToBlocks(
  html: string
): Promise<{ blocks: TextBlock[]; imageCount: number }> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks: TextBlock[] = [];
  let idx = 0;
  let imageCount = 0;

  const pushImageElement = async (imgEl: HTMLImageElement) => {
    const src = imgEl.getAttribute('src') || '';
    if (!src.startsWith('data:image/')) return;
    const dims = await measureImageDataUrl(src);
    imageCount += 1;
    blocks.push({
      id: `docx-fig-${++idx}`,
      type: 'figure',
      text: imgEl.getAttribute('alt') || `Image ${imageCount}`,
      sourcePage: 1,
      imageDataUrl: src,
      imageWidth: dims.width,
      imageHeight: dims.height,
      figureKind: 'image',
    });
  };

  const walk = async (node: Element) => {
    const tag = node.tagName.toLowerCase();

    if (tag === 'img') {
      await pushImageElement(node as HTMLImageElement);
      return;
    }

    if (tag === 'hr') {
      blocks.push({ id: `docx-${++idx}`, type: 'divider', text: '', sourcePage: 1 });
      return;
    }

    if (tag === 'h1' || tag === 'h2') {
      const text = normalizeText(node.textContent || '');
      if (text) {
        blocks.push({ id: `docx-${++idx}`, type: 'heading', text, sourcePage: 1 });
      }
      const imgs = node.querySelectorAll('img');
      for (const im of Array.from(imgs)) await pushImageElement(im);
      return;
    }

    if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const text = normalizeText(node.textContent || '');
      if (text) {
        blocks.push({ id: `docx-${++idx}`, type: 'subheading', text, sourcePage: 1 });
      }
      const imgs = node.querySelectorAll('img');
      for (const im of Array.from(imgs)) await pushImageElement(im);
      return;
    }

    if (tag === 'blockquote') {
      const text = normalizeText(node.textContent || '');
      if (text) {
        blocks.push({ id: `docx-${++idx}`, type: 'quote', text, sourcePage: 1 });
      }
      const imgs = node.querySelectorAll('img');
      for (const im of Array.from(imgs)) await pushImageElement(im);
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.querySelectorAll(':scope > li'));
      for (let i = 0; i < items.length; i++) {
        const li = items[i];
        const text = normalizeText(li.textContent || '');
        if (text) {
          const prefix = tag === 'ol' ? `${i + 1}. ` : '• ';
          blocks.push({
            id: `docx-${++idx}`,
            type: 'paragraph',
            text: `${prefix}${text}`,
            sourcePage: 1,
          });
        }
        const imgs = li.querySelectorAll('img');
        for (const im of Array.from(imgs)) await pushImageElement(im);
      }
      return;
    }

    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr'));
      for (const row of rows) {
        const cells = Array.from(row.querySelectorAll('th, td'))
          .map((c) => normalizeText(c.textContent || ''))
          .filter(Boolean);
        if (cells.length > 0) {
          blocks.push({
            id: `docx-${++idx}`,
            type: 'paragraph',
            text: cells.join('  |  '),
            sourcePage: 1,
          });
        }
        const imgs = row.querySelectorAll('img');
        for (const im of Array.from(imgs)) await pushImageElement(im);
      }
      return;
    }

    if (tag === 'p' || tag === 'div') {
      const hasNestedBlock = Boolean(
        node.querySelector('p, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote, hr')
      );
      if (hasNestedBlock) {
        for (const child of Array.from(node.children)) {
          await walk(child);
        }
        return;
      }

      const text = normalizeText(node.textContent || '');
      if (text) {
        blocks.push({ id: `docx-${++idx}`, type: 'paragraph', text, sourcePage: 1 });
      }
      const imgs = node.querySelectorAll('img');
      for (const im of Array.from(imgs)) await pushImageElement(im);
      return;
    }

    for (const child of Array.from(node.children)) {
      await walk(child);
    }
  };

  for (const child of Array.from(doc.body.children)) {
    await walk(child);
  }

  return { blocks, imageCount };
}

async function extractWordDocument(
  file: File,
  onProgress?: (progress: ExtractProgress) => void
): Promise<ParsedDocument> {
  const lower = file.name.toLowerCase();
  onProgress?.({ current: 1, total: 2, stage: 'Reading Word document…' });

  if (lower.endsWith('.rtf')) {
    const raw = await file.text();
    const cleaned = stripRtfToText(raw);
    const blocks = plainTextToBlocks(cleaned, 1, 'rtf');
    if (blocks.length === 0) {
      throw new Error('No readable text was found in this RTF document.');
    }
    const firstHeading = blocks.find((b) => b.type === 'heading');
    return {
      id: `doc-${Date.now()}`,
      title: firstHeading?.text || makeTitle(file.name),
      author: '',
      fileName: file.name,
      fileSizeBytes: file.size,
      sourcePageCount: Math.max(1, Math.ceil(cleaned.split(/\s+/).length / 320)),
      extractedAt: new Date().toISOString(),
      isSample: false,
      imageCount: 0,
      equationCount: 0,
      blocks,
    };
  }

  const buffer = await file.arrayBuffer();

  // Try mammoth first (works for .docx and any .docx misnamed as .doc)
  try {
    const mammothMod = await import('mammoth');
    const mammoth = (mammothMod.default ?? mammothMod) as {
      convertToHtml: (input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
    };
    const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
    onProgress?.({ current: 2, total: 2, stage: 'Formatting chapters and images…' });
    const { blocks, imageCount } = await extractDocxHtmlToBlocks(result.value || '');
    const words = blocks
      .filter((b) => b.type !== 'figure')
      .reduce((sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length, 0);

    if (blocks.length > 0 && (words > 0 || imageCount > 0)) {
      const firstHeading = blocks.find((b) => b.type === 'heading');
      return {
        id: `doc-${Date.now()}`,
        title: firstHeading && firstHeading.text.length <= 80 ? firstHeading.text : makeTitle(file.name),
        author: '',
        fileName: file.name,
        fileSizeBytes: file.size,
        sourcePageCount: Math.max(1, Math.ceil(words / 320) || 1),
        extractedAt: new Date().toISOString(),
        isSample: false,
        imageCount,
        equationCount: 0,
        blocks,
      };
    }
  } catch {
    // Fall through to legacy .doc extraction if file is Word 97-2003 binary
  }

  if (lower.endsWith('.doc')) {
    const legacyText = extractLegacyDocText(buffer);
    const blocks = plainTextToBlocks(legacyText, 1, 'doc');
    if (blocks.length > 0) {
      const words = blocks.reduce((sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length, 0);
      return {
        id: `doc-${Date.now()}`,
        title: makeTitle(file.name),
        author: '',
        fileName: file.name,
        fileSizeBytes: file.size,
        sourcePageCount: Math.max(1, Math.ceil(words / 320)),
        extractedAt: new Date().toISOString(),
        isSample: false,
        imageCount: 0,
        equationCount: 0,
        blocks,
      };
    }
    throw new Error('Could not read this legacy .doc file. Please save it as .docx or PDF and try again.');
  }

  throw new Error('No readable text or images were found in this Word document.');
}

async function extractPlainTextDocument(
  file: File,
  onProgress?: (progress: ExtractProgress) => void
): Promise<ParsedDocument> {
  onProgress?.({ current: 1, total: 1, stage: 'Reading text file…' });
  const raw = await file.text();
  const blocks = plainTextToBlocks(raw, 1, 'txt');
  if (blocks.length === 0) {
    throw new Error('This document appears to be empty.');
  }
  const words = blocks
    .filter((b) => b.type !== 'figure')
    .reduce((sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length, 0);
  const firstHeading = blocks.find((b) => b.type === 'heading');
  return {
    id: `doc-${Date.now()}`,
    title: firstHeading && firstHeading.text.length <= 80 ? firstHeading.text : makeTitle(file.name),
    author: '',
    fileName: file.name,
    fileSizeBytes: file.size,
    sourcePageCount: Math.max(1, Math.ceil(words / 320)),
    extractedAt: new Date().toISOString(),
    isSample: false,
    imageCount: 0,
    equationCount: 0,
    blocks,
  };
}

/**
 * Unified converter accepting PDFs (standard & scanned with OCR), Word files (.docx, .doc, .rtf),
 * and plain text/Markdown files. Image files (JPEG, PNG, etc.) are not accepted.
 */
export async function extractAnyDocument(
  file: File,
  onProgress?: (progress: ExtractProgress) => void
): Promise<ParsedDocument> {
  const kind = classifyDocumentFile(file);
  if (!kind) {
    throw new Error(
      'Unsupported file type. Please upload a PDF, scanned PDF, Word file (.docx, .doc, .rtf), or text file.'
    );
  }

  if (kind === 'pdf') {
    return extractPdfToDocument(file, (current, total, stage) => {
      onProgress?.({ current, total, stage });
    });
  }

  if (kind === 'word') {
    return extractWordDocument(file, onProgress);
  }

  return extractPlainTextDocument(file, onProgress);
}
