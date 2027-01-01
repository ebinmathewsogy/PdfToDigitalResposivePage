import { useState, type DragEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileUp,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
  AlertCircle,
} from 'lucide-react';
import { DEVICE_FORMAT_LIST } from '@/src/lib/deviceFormats';
import type { DeviceFormatId } from '@/src/types/document';

interface UploadViewProps {
  selectedFormat: DeviceFormatId;
  onSelectFormat: (id: DeviceFormatId) => void;
  onFileSelected: (file: File) => void;
  onOpenSample: () => void;
  isExtracting: boolean;
  progress: { current: number; total: number } | null;
  errorMessage: string | null;
  onTriggerUpload: () => void;
}

function FormatGlyph({ id, className }: { id: DeviceFormatId; className?: string }) {
  if (id === 'phone') return <Smartphone className={className} aria-hidden="true" />;
  if (id === 'tablet') return <Tablet className={className} aria-hidden="true" />;
  if (id === 'laptop') return <Laptop className={className} aria-hidden="true" />;
  return <Monitor className={className} aria-hidden="true" />;
}

const PREVIEW_TEXT_SAMPLE = [
  'Reflowing a static PDF restores the quiet rhythm of a printed book across every screen you carry.',
  'Hyphenated breaks rejoin naturally, margins expand with care, and each page turns right to left without pinching or zooming.',
];

export function UploadView({
  selectedFormat,
  onSelectFormat,
  onFileSelected,
  onOpenSample,
  isExtracting,
  progress,
  errorMessage,
  onTriggerUpload,
}: UploadViewProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    onFileSelected(file);
  };

  const activeSpec =
    DEVICE_FORMAT_LIST.find((f) => f.id === selectedFormat) ?? DEVICE_FORMAT_LIST[1];

  // Dynamic miniature book sheet dimensions scaled proportionally inside the right preview panel
  const previewFrameStyle =
    selectedFormat === 'phone'
      ? { width: '176px', height: '344px', padding: '24px 18px' }
      : selectedFormat === 'tablet'
        ? { width: '256px', height: '332px', padding: '28px 24px' }
        : selectedFormat === 'laptop'
          ? { width: '360px', height: '232px', padding: '24px 36px' }
          : { width: '390px', height: '246px', padding: '26px 42px' };

  const progressPct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <main className="mx-auto max-w-[1320px] px-5 sm:px-8 pb-20">
      {/* Split Hero: Left upload studio, Right live book-proportion specimen */}
      <section
        id="upload"
        className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 pt-10 pb-14 lg:pt-14 lg:pb-16 items-stretch"
      >
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-[13px] font-medium text-[#5F5B54] mb-3">
            PDF to digital book converter · Processed locally in your browser
          </p>

          <h1
            className="font-serif text-[clamp(2.25rem,4.1vw,3.45rem)] font-semibold leading-[1.09] tracking-[-0.025em] text-[#1C1A18] max-w-[15ch]"
            style={{ textWrap: 'balance' }}
          >
            Turn any PDF into a responsive book.
          </h1>

          <p className="mt-4 text-[16px] leading-[1.65] text-[#5F5B54] max-w-[50ch]">
            Extract clean digital text from uploaded PDF files, flip through pages like a printed book, and download properly sized PDFs for Phone, Tablet, Laptop, or Mac.
          </p>

          {/* Drop zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !isExtracting && onTriggerUpload()}
            role="button"
            tabIndex={0}
            aria-label="Upload PDF file"
            onKeyDown={(e) => {
              if (!isExtracting && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onTriggerUpload();
              }
            }}
            className={`mt-8 cursor-pointer rounded-xl border border-dashed px-6 py-8 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 ${
              isDragging
                ? 'border-[#1E3A8A] bg-[#EFF4FF]'
                : 'border-[#C8C3B8] bg-white hover:border-[#1E3A8A]/70 hover:bg-[#FFFFFF]'
            }`}
          >
            {isExtracting ? (
              <div className="mx-auto max-w-xs py-1">
                <p className="text-[14px] font-medium text-[#1C1A18]">
                  Extracting digital text…
                </p>
                <p className="mt-1 font-mono text-[12px] text-[#5F5B54] tabular-nums">
                  {progress
                    ? `Page ${progress.current} of ${progress.total} · ${progressPct}%`
                    : 'Reading PDF structure'}
                </p>
                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#E9E6DF]">
                  <div
                    className="h-full bg-[#1E3A8A] transition-all duration-200"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <FileUp className="h-6 w-6 text-[#1E3A8A] mb-3" aria-hidden="true" />
                <p className="text-[15px] font-semibold text-[#1C1A18]">
                  Drop your PDF here, or click to choose a file
                </p>
                <p className="mt-1.5 text-[13px] text-[#5F5B54]">
                  Supports text-based PDFs · Target output: {activeSpec.label} ({activeSpec.widthMm} × {activeSpec.heightMm} mm)
                </p>
              </div>
            )}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Secondary action: preview built-in sample book immediately */}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
            <button
              type="button"
              onClick={onOpenSample}
              className="cursor-pointer inline-flex items-center gap-2 font-medium text-[#1E3A8A] hover:text-[#172E6E] transition-colors whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Preview with sample book</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            <span className="hidden sm:inline text-[#C8C3B8]" aria-hidden="true">·</span>
            <span className="text-[13px] text-[#5F5B54]">
              Files never leave your device
            </span>
          </div>
        </div>

        {/* Right column: Tactile book-sheet specimen reacting live to selected device size */}
        <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-[#E2DFD8] bg-[#ECEAE4]/70 p-6 sm:p-8 min-h-[430px]">
          {/* Interactive format switcher bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Preview device proportion"
              className="inline-flex items-center gap-1 rounded-lg bg-[#E2DFD8]/75 p-1"
            >
              {DEVICE_FORMAT_LIST.map((fmt) => {
                const active = fmt.id === selectedFormat;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectFormat(fmt.id)}
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#1C1A18] shadow-sm'
                        : 'text-[#5F5B54] hover:text-[#1C1A18]'
                    }`}
                  >
                    <FormatGlyph id={fmt.id} className="h-3.5 w-3.5 shrink-0" />
                    <span>{fmt.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[12px] text-[#5F5B54] tabular-nums whitespace-nowrap">
              {activeSpec.widthMm} × {activeSpec.heightMm} mm
            </span>
          </div>

          {/* Scaled paper sheet specimen with realistic stacked edges */}
          <div className="flex flex-1 items-center justify-center py-6">
            <div className="relative">
              {/* Stacked book edge layer behind main sheet */}
              <div
                aria-hidden="true"
                className="absolute -right-[5px] top-[5px] bottom-[-5px] w-full rounded-[2px] border border-[#DBD6CC] bg-[#EFECE5] transition-all duration-200"
              />
              <div
                aria-hidden="true"
                className="absolute -right-[2.5px] top-[2.5px] bottom-[-2.5px] w-full rounded-[2px] border border-[#E0DCD3] bg-[#F7F4ED] transition-all duration-200"
              />

              {/* Active foreground book sheet */}
              <div
                className="relative flex flex-col justify-between rounded-[2px] bg-[#FBF8F1] text-[#231F1A] book-elevation font-serif transition-all duration-200 overflow-hidden max-w-full"
                style={previewFrameStyle}
              >
                <div className="border-b border-[#E4DCCE] pb-1.5 text-center text-[9.5px] text-[#6D655A] truncate">
                  The Architecture of Quiet Reading
                </div>

                <div className="my-auto py-3">
                  <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#1C1A18] mb-2">
                    Chapter 1: Quiet Pages
                  </p>
                  <p className="text-[10.5px] leading-[1.62] text-[#2D2924]">
                    {PREVIEW_TEXT_SAMPLE[0]}
                  </p>
                  {selectedFormat !== 'laptop' && (
                    <p className="mt-2 text-[10.5px] leading-[1.62] text-[#2D2924]">
                      {PREVIEW_TEXT_SAMPLE[1]}
                    </p>
                  )}
                </div>

                <div className="text-center font-mono text-[9.5px] text-[#6D655A] tabular-nums">
                  {activeSpec.aspectRatioLabel} · 1 / 12
                </div>
              </div>
            </div>
          </div>

          <p className="text-[13px] text-[#5F5B54] text-center max-w-md mx-auto">
            {activeSpec.description}
          </p>
        </div>
      </section>

      {/* Full-width 4-column Device Size Comparison Strip */}
      <section
        id="formats"
        className="border-t border-[#E2DFD8] pt-12 pb-14"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-serif text-[26px] font-semibold tracking-[-0.02em] text-[#1C1A18]">
              Four responsive PDF sizes
            </h2>
            <p className="mt-1 text-[14px] text-[#5F5B54]">
              Every format is freshly paginated to match the physical proportion of its screen.
            </p>
          </div>
          <span className="text-[13px] text-[#5F5B54] font-mono tabular-nums">
            Portrait &amp; widescreen PDF export
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2DFD8] border border-[#E2DFD8] rounded-xl overflow-hidden">
          {DEVICE_FORMAT_LIST.map((fmt) => {
            const isSelected = fmt.id === selectedFormat;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onSelectFormat(fmt.id)}
                className={`cursor-pointer text-left p-6 transition-colors duration-150 flex flex-col justify-between min-h-[170px] ${
                  isSelected
                    ? 'bg-white'
                    : 'bg-[#FAF9F6] hover:bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[16px] font-semibold text-[#1C1A18]">
                      {fmt.label}
                    </span>
                    <FormatGlyph
                      id={fmt.id}
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? 'text-[#1E3A8A]' : 'text-[#78736A]'
                      }`}
                    />
                  </div>
                  <p className="mt-1 font-mono text-[12px] text-[#5F5B54] tabular-nums">
                    {fmt.widthMm} × {fmt.heightMm} mm · {fmt.aspectRatioLabel}
                  </p>
                  <p className="mt-3 text-[13.5px] leading-[1.55] text-[#5F5B54]">
                    {fmt.description}
                  </p>
                </div>

                <div className="mt-5 text-[12.5px] font-medium">
                  {isSelected ? (
                    <span className="text-[#1E3A8A]">Selected edition</span>
                  ) : (
                    <span className="text-[#78736A]">Select format</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quiet 3-step Editorial Process Strip */}
      <section
        id="process"
        className="border-t border-[#E2DFD8] pt-12"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <p className="font-mono text-[12px] text-[#5F5B54] tabular-nums mb-2">01</p>
            <h3 className="font-serif text-[20px] font-semibold text-[#1C1A18]">
              Extract clean digital text
            </h3>
            <p className="mt-2 text-[14.5px] leading-[1.65] text-[#5F5B54]">
              Folio reads text directly from your uploaded PDF, rejoins hyphenated line breaks, strips repetitive page numbers, and detects headings automatically.
            </p>
          </div>
          <div>
            <p className="font-mono text-[12px] text-[#5F5B54] tabular-nums mb-2">02</p>
            <h3 className="font-serif text-[20px] font-semibold text-[#1C1A18]">
              Flip pages like a real book
            </h3>
            <p className="mt-2 text-[14.5px] leading-[1.65] text-[#5F5B54]">
              Read in crisp single-page mode or a two-page open spread with realistic spine shading, smooth page-turn motion, arrow keys, swipe gestures, and chapter jumps.
            </p>
          </div>
          <div>
            <p className="font-mono text-[12px] text-[#5F5B54] tabular-nums mb-2">03</p>
            <h3 className="font-serif text-[20px] font-semibold text-[#1C1A18]">
              Download in any device size
            </h3>
            <p className="mt-2 text-[14.5px] leading-[1.65] text-[#5F5B54]">
              Export freshly typeset PDF files tailored to Phone, Tablet, Laptop, or Mac dimensions, complete with matching paper tone, font size, margins, and page numbers.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
