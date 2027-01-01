import { useMemo } from 'react';
import {
  BookOpen,
  Download,
  FileText,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import {
  DEVICE_FORMAT_LIST,
  FONT_SCALE_FACTORS,
  MARGIN_SCALE_FACTORS,
  PAPER_PALETTES,
} from '@/src/lib/deviceFormats';
import { downloadPlainText } from '@/src/lib/pdfExporter';
import { paginateDocument } from '@/src/lib/textPaginator';
import type {
  BookFontFamily,
  BookSettings,
  DeviceFormatId,
  FontScaleId,
  MarginScaleId,
  PaperTheme,
  ParsedDocument,
  ViewMode,
} from '@/src/types/document';

interface ExportPanelProps {
  doc: ParsedDocument;
  settings: BookSettings;
  onUpdateSettings: (patch: Partial<BookSettings>) => void;
  onDownloadFormat: (formatId: DeviceFormatId) => void;
  onDownloadAll: () => void;
  onChangeView: (view: ViewMode) => void;
  onNotify: (message: string) => void;
}

function FormatIcon({ id, className }: { id: DeviceFormatId; className?: string }) {
  if (id === 'phone') return <Smartphone className={className} aria-hidden="true" />;
  if (id === 'tablet') return <Tablet className={className} aria-hidden="true" />;
  if (id === 'laptop') return <Laptop className={className} aria-hidden="true" />;
  return <Monitor className={className} aria-hidden="true" />;
}

export function ExportPanel({
  doc,
  settings,
  onUpdateSettings,
  onDownloadFormat,
  onDownloadAll,
  onChangeView,
  onNotify,
}: ExportPanelProps) {
  // Dynamically compute exact page count for each of the 4 responsive device formats
  const formatPageCounts = useMemo(() => {
    const counts: Record<DeviceFormatId, number> = {
      phone: 1,
      tablet: 1,
      laptop: 1,
      mac: 1,
    };
    for (const fmt of DEVICE_FORMAT_LIST) {
      counts[fmt.id] = paginateDocument(doc, { ...settings, formatId: fmt.id }).pages.length;
    }
    return counts;
  }, [doc, settings]);

  const palette = PAPER_PALETTES[settings.paperTheme];

  return (
    <main className="mx-auto max-w-[1160px] px-5 sm:px-8 py-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2DFD8]">
        <div>
          <h1 className="font-serif text-[28px] font-semibold tracking-[-0.02em] text-[#1C1A18]">
            Responsive PDF Downloads
          </h1>
          <p className="mt-1 text-[14.5px] text-[#5F5B54]">
            Choose a device size to preview or download <span className="text-[#1C1A18] font-medium">{doc.title}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const name = downloadPlainText(doc);
              onNotify(`Downloaded ${name}`);
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#DBD7CE] bg-white px-4 py-2 text-[13px] font-medium text-[#1C1A18] hover:bg-[#FAF9F6] transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download TXT</span>
          </button>
          <button
            type="button"
            onClick={onDownloadAll}
            className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#172E6E] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download all 4 PDFs</span>
          </button>
        </div>
      </div>

      {/* Shared Export Styling Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 py-6 border-b border-[#E2DFD8]">
        <div>
          <p className="text-[12px] font-medium text-[#5F5B54] mb-2">Typeface</p>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#E6E3DC] p-1">
            {(['serif', 'sans'] as BookFontFamily[]).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => onUpdateSettings({ fontFamily: fam })}
                className={`cursor-pointer rounded-md py-1.5 text-[12.5px] font-medium transition-colors ${
                  settings.fontFamily === fam
                    ? 'bg-white text-[#1C1A18] shadow-sm'
                    : 'text-[#5F5B54] hover:text-[#1C1A18]'
                } ${fam === 'serif' ? 'font-serif' : 'font-sans'}`}
              >
                {fam === 'serif' ? 'Serif' : 'Sans'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[12px] font-medium text-[#5F5B54] mb-2">Text size</p>
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#E6E3DC] p-1">
            {(Object.keys(FONT_SCALE_FACTORS) as FontScaleId[]).map((scaleId) => (
              <button
                key={scaleId}
                type="button"
                onClick={() => onUpdateSettings({ fontScale: scaleId })}
                className={`cursor-pointer rounded-md py-1.5 text-[12px] font-medium transition-colors ${
                  settings.fontScale === scaleId
                    ? 'bg-white text-[#1C1A18] shadow-sm'
                    : 'text-[#5F5B54] hover:text-[#1C1A18]'
                }`}
              >
                {FONT_SCALE_FACTORS[scaleId].short}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[12px] font-medium text-[#5F5B54] mb-2">Page margins</p>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#E6E3DC] p-1">
            {(Object.keys(MARGIN_SCALE_FACTORS) as MarginScaleId[]).map((mId) => (
              <button
                key={mId}
                type="button"
                onClick={() => onUpdateSettings({ marginScale: mId })}
                className={`cursor-pointer rounded-md py-1.5 text-[12px] font-medium transition-colors ${
                  settings.marginScale === mId
                    ? 'bg-white text-[#1C1A18] shadow-sm'
                    : 'text-[#5F5B54] hover:text-[#1C1A18]'
                }`}
              >
                {MARGIN_SCALE_FACTORS[mId].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[12px] font-medium text-[#5F5B54] mb-2">PDF paper tone</p>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#E6E3DC] p-1">
            {(['white', 'paper', 'night'] as PaperTheme[]).map((tone) => (
              <button
                key={tone}
                type="button"
                onClick={() => onUpdateSettings({ paperTheme: tone })}
                className={`cursor-pointer rounded-md py-1.5 text-[12px] font-medium transition-colors ${
                  settings.paperTheme === tone
                    ? 'bg-white text-[#1C1A18] shadow-sm'
                    : 'text-[#5F5B54] hover:text-[#1C1A18]'
                }`}
              >
                {tone === 'white' ? 'White' : tone === 'paper' ? 'Paper' : 'Night'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Proportional Format Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-8">
        {DEVICE_FORMAT_LIST.map((fmt) => {
          const isCurrent = fmt.id === settings.formatId;
          // Exact visual aspect ratio scaled inside a consistent 116px preview frame
          const maxDim = 92;
          const scale = maxDim / Math.max(fmt.widthMm, fmt.heightMm);
          const rectW = Math.round(fmt.widthMm * scale);
          const rectH = Math.round(fmt.heightMm * scale);
          const estPages = formatPageCounts[fmt.id];

          return (
            <div
              key={fmt.id}
              className={`flex flex-col justify-between rounded-xl border bg-white p-6 transition-colors ${
                isCurrent ? 'border-[#1E3A8A]/50' : 'border-[#E2DFD8]'
              }`}
            >
              <div>
                {/* Proportional visual page sheet icon */}
                <div className="flex h-28 items-center justify-center rounded-lg bg-[#F5F4F0] mb-5">
                  <div
                    className="rounded-[2px] flex flex-col justify-between p-2 transition-colors"
                    style={{
                      width: `${rectW}px`,
                      height: `${rectH}px`,
                      backgroundColor: palette.pageBg,
                      border: `1px solid ${palette.pageRule}`,
                      boxShadow: '0 4px 10px -4px rgba(28, 26, 24, 0.14)',
                    }}
                  >
                    <div
                      className="h-[2px] w-2/3 mx-auto rounded-full opacity-50"
                      style={{ backgroundColor: palette.pageMuted }}
                    />
                    <div className="space-y-1">
                      <div className="h-[2px] w-full rounded-full opacity-25" style={{ backgroundColor: palette.pageText }} />
                      <div className="h-[2px] w-5/6 rounded-full opacity-25" style={{ backgroundColor: palette.pageText }} />
                      <div className="h-[2px] w-4/5 rounded-full opacity-25" style={{ backgroundColor: palette.pageText }} />
                    </div>
                    <div
                      className="h-[2px] w-1/4 mx-auto rounded-full opacity-40"
                      style={{ backgroundColor: palette.pageMuted }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[17px] font-semibold text-[#1C1A18]">{fmt.label}</h2>
                  <FormatIcon id={fmt.id} className="h-4 w-4 text-[#5F5B54]" />
                </div>
                <p className="mt-1 font-mono text-[12px] text-[#5F5B54] tabular-nums">
                  {fmt.widthMm} × {fmt.heightMm} mm · {estPages} pages
                </p>
                <p className="mt-2.5 text-[13.5px] leading-[1.55] text-[#5F5B54]">
                  {fmt.description}
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onDownloadFormat(fmt.id)}
                  className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-[13px] font-medium text-white hover:bg-[#172E6E] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download {fmt.label} PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      formatId: fmt.id,
                      spreadMode: fmt.id === 'phone' ? false : settings.spreadMode,
                    });
                    onChangeView('reader');
                  }}
                  className="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DBD7CE] bg-white px-4 py-2 text-[12.5px] font-medium text-[#1C1A18] hover:bg-[#FAF9F6] transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Preview in reader</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
