import type {
  DeviceFormatId,
  DeviceFormatSpec,
  FontScaleId,
  MarginScaleId,
  PaperPalette,
  PaperTheme,
} from '@/src/types/document';

export const DEVICE_FORMATS: Record<DeviceFormatId, DeviceFormatSpec> = {
  phone: {
    id: 'phone',
    label: 'Phone',
    shortLabel: 'Phone',
    deviceSubtitle: '108 × 216 mm',
    description: 'Tall portrait layout tuned for comfortable one-handed mobile reading with zero pinching or zooming.',
    orientation: 'portrait',
    widthMm: 108,
    heightMm: 216,
    aspectRatioLabel: '1 : 2',
    pageWidthPx: 320,
    pageHeightPx: 640,
    basePdfFontPt: 11.5,
    baseReaderFontPx: 14.5,
    supportsSpread: true,
    defaultSpread: false,
    baseMarginMm: { top: 15, right: 11, bottom: 15, left: 11 },
    basePaddingPx: { top: 44, right: 28, bottom: 42, left: 28 },
  },
  tablet: {
    id: 'tablet',
    label: 'Tablet',
    shortLabel: 'Tablet',
    deviceSubtitle: '153 × 204 mm',
    description: 'Classic 3:4 book proportion matching standard tablets and e-readers with generous breathing room.',
    orientation: 'portrait',
    widthMm: 153,
    heightMm: 204,
    aspectRatioLabel: '3 : 4',
    pageWidthPx: 430,
    pageHeightPx: 574,
    basePdfFontPt: 11,
    baseReaderFontPx: 14.5,
    supportsSpread: true,
    defaultSpread: true,
    baseMarginMm: { top: 19, right: 17, bottom: 19, left: 17 },
    basePaddingPx: { top: 50, right: 42, bottom: 48, left: 42 },
  },
  laptop: {
    id: 'laptop',
    label: 'Laptop',
    shortLabel: 'Laptop',
    deviceSubtitle: '254 × 160 mm',
    description: 'Balanced 16:10 widescreen page sized to fit 13–15 inch laptop displays with clear reading columns.',
    orientation: 'landscape',
    widthMm: 254,
    heightMm: 160,
    aspectRatioLabel: '16 : 10',
    pageWidthPx: 560,
    pageHeightPx: 353,
    basePdfFontPt: 11,
    baseReaderFontPx: 13.5,
    supportsSpread: true,
    defaultSpread: false,
    baseMarginMm: { top: 20, right: 32, bottom: 20, left: 32 },
    basePaddingPx: { top: 44, right: 64, bottom: 42, left: 64 },
  },
  mac: {
    id: 'mac',
    label: 'Mac',
    shortLabel: 'Mac',
    deviceSubtitle: '297 × 186 mm',
    description: 'Editorial Retina desktop folio formatted for MacBook Pro and iMac screens with wide book margins.',
    orientation: 'landscape',
    widthMm: 297,
    heightMm: 186,
    aspectRatioLabel: '16 : 10',
    pageWidthPx: 640,
    pageHeightPx: 401,
    basePdfFontPt: 11.5,
    baseReaderFontPx: 14,
    supportsSpread: true,
    defaultSpread: false,
    baseMarginMm: { top: 24, right: 40, bottom: 24, left: 40 },
    basePaddingPx: { top: 48, right: 76, bottom: 46, left: 76 },
  },
};

export const DEVICE_FORMAT_LIST: DeviceFormatSpec[] = [
  DEVICE_FORMATS.phone,
  DEVICE_FORMATS.tablet,
  DEVICE_FORMATS.laptop,
  DEVICE_FORMATS.mac,
];

export const FONT_SCALE_FACTORS: Record<FontScaleId, { label: string; factor: number; short: string }> = {
  compact: { label: 'Compact', factor: 0.88, short: 'S' },
  standard: { label: 'Standard', factor: 1.0, short: 'M' },
  large: { label: 'Large', factor: 1.16, short: 'L' },
  xlarge: { label: 'Extra Large', factor: 1.32, short: 'XL' },
};

export const MARGIN_SCALE_FACTORS: Record<MarginScaleId, { label: string; factor: number }> = {
  narrow: { label: 'Narrow', factor: 0.78 },
  balanced: { label: 'Balanced', factor: 1.0 },
  generous: { label: 'Generous', factor: 1.28 },
};

export const PAPER_PALETTES: Record<PaperTheme, PaperPalette> = {
  white: {
    id: 'white',
    label: 'Crisp White',
    pageBg: '#FFFFFF',
    pageText: '#1C1A18',
    pageMuted: '#68645E',
    pageRule: '#E5E2DC',
    pageEdge: '#EFEDE8',
    pdfBgRgb: [255, 255, 255],
    pdfTextRgb: [28, 26, 24],
    pdfMutedRgb: [104, 100, 94],
    pdfRuleRgb: [222, 219, 212],
    isDark: false,
  },
  paper: {
    id: 'paper',
    label: 'Warm Paper',
    pageBg: '#FBF8F1',
    pageText: '#231F1A',
    pageMuted: '#6D655A',
    pageRule: '#E4DCCE',
    pageEdge: '#EFE9DD',
    pdfBgRgb: [251, 248, 241],
    pdfTextRgb: [35, 31, 26],
    pdfMutedRgb: [109, 101, 90],
    pdfRuleRgb: [222, 213, 198],
    isDark: false,
  },
  night: {
    id: 'night',
    label: 'Night Ink',
    pageBg: '#1B1815',
    pageText: '#EDE7DC',
    pageMuted: '#A49B8F',
    pageRule: '#342E28',
    pageEdge: '#24201B',
    pdfBgRgb: [27, 24, 21],
    pdfTextRgb: [237, 231, 220],
    pdfMutedRgb: [164, 155, 143],
    pdfRuleRgb: [52, 46, 40],
    isDark: true,
  },
};

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function slugifyFileName(name: string): string {
  return name
    .replace(/\.pdf$/i, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'folio-book';
}
