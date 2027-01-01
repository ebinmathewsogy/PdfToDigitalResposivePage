export type DeviceFormatId = 'phone' | 'tablet' | 'laptop' | 'mac';

export type PaperTheme = 'white' | 'paper' | 'night';

export type BookFontFamily = 'serif' | 'sans';

export type FontScaleId = 'compact' | 'standard' | 'large' | 'xlarge';

export type MarginScaleId = 'narrow' | 'balanced' | 'generous';

export type ViewMode = 'reader' | 'editor' | 'formats';

export interface DeviceFormatSpec {
  id: DeviceFormatId;
  label: string;
  shortLabel: string;
  deviceSubtitle: string;
  description: string;
  orientation: 'portrait' | 'landscape';
  widthMm: number;
  heightMm: number;
  aspectRatioLabel: string;
  /** Preview dimensions in CSS pixels for a single book page */
  pageWidthPx: number;
  pageHeightPx: number;
  /** Recommended base PDF font size in pt */
  basePdfFontPt: number;
  /** Recommended base reader font size in px */
  baseReaderFontPx: number;
  /** Whether two-page book spread is natural for this device format */
  supportsSpread: boolean;
  defaultSpread: boolean;
  /** Margin multiplier in mm for PDF export */
  baseMarginMm: { top: number; right: number; bottom: number; left: number };
  /** Padding inside the preview page sheet in px */
  basePaddingPx: { top: number; right: number; bottom: number; left: number };
}

export interface BookSettings {
  formatId: DeviceFormatId;
  spreadMode: boolean;
  paperTheme: PaperTheme;
  fontFamily: BookFontFamily;
  fontScale: FontScaleId;
  marginScale: MarginScaleId;
  showRunningHeader: boolean;
  showPageNumbers: boolean;
  includeCoverPage: boolean;
  justifyText: boolean;
}

export type AppThemeMode = 'light' | 'dark';

export type FigureKind = 'image' | 'equation' | 'diagram';

export type TextBlockType = 'heading' | 'subheading' | 'paragraph' | 'quote' | 'divider' | 'figure';

export interface TextBlock {
  id: string;
  type: TextBlockType;
  text: string;
  sourcePage?: number;
  /** Cropped PNG data URL for extracted images, diagrams, or equations */
  imageDataUrl?: string;
  /** Natural pixel width of the cropped image */
  imageWidth?: number;
  /** Natural pixel height of the cropped image */
  imageHeight?: number;
  /** Visual classification */
  figureKind?: FigureKind;
}

export interface ParsedDocument {
  id: string;
  title: string;
  author: string;
  fileName: string;
  fileSizeBytes: number;
  sourcePageCount: number;
  extractedAt: string;
  isSample?: boolean;
  imageCount?: number;
  equationCount?: number;
  blocks: TextBlock[];
}

export interface PageLine {
  id: string;
  blockId: string;
  blockType: TextBlockType;
  text: string;
  /** True if this is the very first line of a paragraph (eligible for indent or drop-space) */
  isFirstLineOfBlock: boolean;
  /** True if this is the last line of a paragraph (avoid justifying last line) */
  isLastLineOfBlock: boolean;
  /** Extra top spacing in px before this line */
  spaceBeforePx: number;
  /** Exact rendered font size in px */
  fontSizePx: number;
  /** Exact rendered line height in px */
  lineHeightPx: number;
  /** Optional chapter label when a heading starts a section */
  isSectionStart?: boolean;
  /** For figure lines (cropped PDF image, diagram, or equation) */
  imageDataUrl?: string;
  imageWidthPx?: number;
  imageHeightPx?: number;
  figureKind?: FigureKind;
}

export interface ReflowedPage {
  pageNumber: number; // 1-indexed
  kind: 'cover' | 'content';
  runningSection: string;
  lines: PageLine[];
  /** For cover pages */
  coverTitle?: string;
  coverAuthor?: string;
  coverMeta?: string;
  coverExcerpt?: string;
  /** First heading appearing on this page (used for Table of Contents jumps) */
  firstHeadingTitle?: string;
}

export interface ChapterEntry {
  title: string;
  pageNumber: number;
}

export interface PaperPalette {
  id: PaperTheme;
  label: string;
  pageBg: string;
  pageText: string;
  pageMuted: string;
  pageRule: string;
  pageEdge: string;
  pdfBgRgb: [number, number, number];
  pdfTextRgb: [number, number, number];
  pdfMutedRgb: [number, number, number];
  pdfRuleRgb: [number, number, number];
  isDark: boolean;
}
