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
  const figTotal = (doc.imageCount ?? 0) + (doc.equationCount ?? 0);

  return (
    <main className="mx-auto max-w-[1160px] px-4 sm:px-8 py-8 pb-16 anim-page-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8D1C4] dark:border-[#2C2722]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#8B2E1B] dark:text-[#D47254] mb-1">
            Print Editions
          </p>
          <h1 className="font-serif text-[32px] font-semibold tracking-[-0.02em] leading-none text-[#1B1815] dark:text-[#EDE7DC]">
            Change Size for Other Devices
          </h1>
          <p className="mt-2 text-[14px] text-[#625B52] dark:text-[#A49B8F]">
            {doc.title}
            {figTotal > 0 ? (
              <span className="font-mono text-[12px] ml-2">
                · {doc.imageCount ?? 0} images · {doc.equationCount ?? 0} equations
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const name = downloadPlainText(doc);
              onNotify(`Downloaded ${name}`);
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-4 py-2 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] hover:border-[#8B2E1B] dark:hover:border-[#D47254] transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download TXT</span>
          </button>
          <button
            type="button"
            onClick={onDownloadAll}
            className="cursor-pointer inline-flex items-center gap-2 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-4 py-2 text-[13px] font-medium text-[#FAF8F3] dark:text-[#141210] hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download all 4 PDFs</span>
          </button>
        </div>
      </div>

      {/* Shared Export Styling Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 py-6 border-b border-[#D8D1C4] dark:border-[#2C2722]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-2">Typeface</p>
          <div className="grid grid-cols-2 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#1B1815] p-0.5">
            {(['serif', 'sans'] as BookFontFamily[]).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => onUpdateSettings({ fontFamily: fam })}
                className={`cursor-pointer rounded-[2px] py-1.5 text-[12.5px] font-medium transition-colors ${
                  settings.fontFamily === fam
                    ? 'bg-[#1B1815] dark:bg-[#EDE7DC] text-[#FAF8F3] dark:text-[#141210]'
                    : 'text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                } ${fam === 'serif' ? 'font-serif' : 'font-sans'}`}
              >
                {fam === 'serif' ? 'Serif' : 'Sans'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-2">Text size</p>
          <div className="grid grid-cols-4 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#1B1815] p-0.5">
            {(Object.keys(FONT_SCALE_FACTORS) as FontScaleId[]).map((scaleId) => (
              <button
                key={scaleId}
                type="button"
                onClick={() => onUpdateSettings({ fontScale: scaleId })}
                className={`cursor-pointer rounded-[2px] py-1.5 text-[12px] font-medium transition-colors ${
                  settings.fontScale === scaleId
                    ? 'bg-[#1B1815] dark:bg-[#EDE7DC] text-[#FAF8F3] dark:text-[#141210]'
                    : 'text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                }`}
              >
                {FONT_SCALE_FACTORS[scaleId].short}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-2">Page margins</p>
          <div className="grid grid-cols-3 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#1B1815] p-0.5">
            {(Object.keys(MARGIN_SCALE_FACTORS) as MarginScaleId[]).map((mId) => (
              <button
                key={mId}
                type="button"
                onClick={() => onUpdateSettings({ marginScale: mId })}
                className={`cursor-pointer rounded-[2px] py-1.5 text-[12px] font-medium transition-colors ${
                  settings.marginScale === mId
                    ? 'bg-[#1B1815] dark:bg-[#EDE7DC] text-[#FAF8F3] dark:text-[#141210]'
                    : 'text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                }`}
              >
                {MARGIN_SCALE_FACTORS[mId].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-2">PDF paper tone</p>
          <div className="grid grid-cols-3 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#1B1815] p-0.5">
            {(['white', 'paper', 'night'] as PaperTheme[]).map((tone) => (
              <button
                key={tone}
                type="button"
                onClick={() => onUpdateSettings({ paperTheme: tone })}
                className={`cursor-pointer rounded-[2px] py-1.5 text-[12px] font-medium transition-colors ${
                  settings.paperTheme === tone
                    ? 'bg-[#1B1815] dark:bg-[#EDE7DC] text-[#FAF8F3] dark:text-[#141210]'
                    : 'text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                }`}
              >
                {tone === 'white' ? 'White' : tone === 'paper' ? 'Paper' : 'Night'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Proportional Format Columns separated by hairline rules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-[#D8D1C4] dark:border-[#2C2722] divide-y sm:divide-y-0 lg:divide-x divide-[#D8D1C4] dark:divide-[#2C2722]">
        {DEVICE_FORMAT_LIST.map((fmt, index) => {
          const isCurrent = fmt.id === settings.formatId;
          const maxDim = 94;
          const scale = maxDim / Math.max(fmt.widthMm, fmt.heightMm);
          const rectW = Math.round(fmt.widthMm * scale);
          const rectH = Math.round(fmt.heightMm * scale);
          const estPages = formatPageCounts[fmt.id];

          return (
            <div
              key={fmt.id}
              className={`relative flex flex-col justify-between p-6 transition-colors ${
                isCurrent
                  ? 'bg-[#FAF8F3] dark:bg-[#1B1815]'
                  : 'hover:bg-[#FAF8F3]/60 dark:hover:bg-[#1B1815]/60'
              }`}
            >
              {isCurrent && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 left-0 right-0 h-[2px] bg-[#8B2E1B] dark:bg-[#D47254]"
                />
              )}

              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-[11px] text-[#8B2E1B] dark:text-[#D47254] tabular-nums">
                    0{index + 1}
                  </span>
                  <FormatIcon id={fmt.id} className="h-4 w-4 text-[#625B52] dark:text-[#A49B8F]" />
                </div>

                <div className="flex h-28 items-center justify-center border border-[#D8D1C4]/80 dark:border-[#2C2722] bg-[#EFEAE0]/70 dark:bg-[#141210] mb-5">
                  <div
                    className="rounded-[2px] flex flex-col justify-between p-2 transition-colors"
                    style={{
                      width: `${rectW}px`,
                      height: `${rectH}px`,
                      backgroundColor: palette.pageBg,
                      border: `1px solid ${palette.pageRule}`,
                      boxShadow: palette.isDark
                        ? '0 8px 16px -8px rgba(0, 0, 0, 0.7)'
                        : '0 6px 14px -6px rgba(27, 24, 21, 0.22)',
                    }}
                  >
                    <div
                      className="h-[2px] w-2/3 mx-auto opacity-50"
                      style={{ backgroundColor: palette.pageMuted }}
                    />
                    <div className="space-y-1">
                      <div className="h-[2px] w-full opacity-25" style={{ backgroundColor: palette.pageText }} />
                      <div className="h-[2px] w-5/6 opacity-25" style={{ backgroundColor: palette.pageText }} />
                      <div className="h-[2px] w-4/5 opacity-25" style={{ backgroundColor: palette.pageText }} />
                    </div>
                    <div
                      className="h-[2px] w-1/4 mx-auto opacity-40"
                      style={{ backgroundColor: palette.pageMuted }}
                    />
                  </div>
                </div>

                <h2 className="font-serif text-[21px] font-semibold tracking-[-0.015em] text-[#1B1815] dark:text-[#EDE7DC]">
                  {fmt.label}
                </h2>
                <p className="mt-1 font-mono text-[12px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                  {fmt.widthMm} × {fmt.heightMm} mm · {estPages} pages
                </p>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => onDownloadFormat(fmt.id)}
                  className="cursor-pointer w-full inline-flex items-center justify-center gap-2 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-4 py-2.5 text-[13px] font-medium text-[#FAF8F3] dark:text-[#141210] hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] transition-colors"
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
                  className="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-transparent px-4 py-2 text-[12.5px] font-medium text-[#1B1815] dark:text-[#EDE7DC] hover:border-[#8B2E1B] dark:hover:border-[#D47254] transition-colors"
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
