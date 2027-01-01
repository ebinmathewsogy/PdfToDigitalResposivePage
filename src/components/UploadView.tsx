import { useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  FileText,
  FileUp,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { DEVICE_FORMAT_LIST, formatBytes } from '@/src/lib/deviceFormats';
import { describeDocumentKind, type ExtractProgress } from '@/src/lib/documentExtractor';
import type { DeviceFormatId } from '@/src/types/document';

interface UploadViewProps {
  detectedFormat: DeviceFormatId;
  selectedFormat: DeviceFormatId;
  isManualOverride: boolean;
  onSelectFormat: (id: DeviceFormatId) => void;
  stagedFile: File | null;
  onStageFile: (file: File) => void;
  onClearStagedFile: () => void;
  onConvert: () => void;
  onOpenSample: () => void;
  isExtracting: boolean;
  progress: ExtractProgress | null;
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
  detectedFormat,
  selectedFormat,
  isManualOverride,
  onSelectFormat,
  stagedFile,
  onStageFile,
  onClearStagedFile,
  onConvert,
  onOpenSample,
  isExtracting,
  progress,
  errorMessage,
  onTriggerUpload,
}: UploadViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [showDevicePicker, setShowDevicePicker] = useState(false);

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
    onStageFile(file);
  };

  const activeSpec =
    DEVICE_FORMAT_LIST.find((f) => f.id === selectedFormat) ?? DEVICE_FORMAT_LIST[1];

  const previewFrameStyle =
    selectedFormat === 'phone'
      ? { width: '176px', height: '332px', padding: '22px 16px' }
      : selectedFormat === 'tablet'
        ? { width: '252px', height: '324px', padding: '26px 22px' }
        : selectedFormat === 'laptop'
          ? { width: '352px', height: '224px', padding: '22px 34px' }
          : { width: '384px', height: '240px', padding: '24px 40px' };

  const progressPct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <main className="mx-auto max-w-[1320px] px-4 sm:px-8 pb-16 anim-page-enter">
      <section
        id="upload"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 pt-8 pb-12 lg:pt-14 lg:pb-16 items-stretch"
      >
        <div className="lg:col-span-6 flex flex-col justify-center">
          <div className="mb-3 inline-flex items-center gap-2 text-[13px] font-medium text-[#5F5B54] dark:text-[#A3A09A]">
            <FormatGlyph id={selectedFormat} className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" />
            <span>
              {isManualOverride ? 'Selected device' : 'Detected device'}:{' '}
              <span className="text-[#1C1A18] dark:text-[#ECEAE5] font-semibold">
                {activeSpec.label}
              </span>{' '}
              <span className="font-mono text-[12px] tabular-nums">
                ({activeSpec.widthMm} × {activeSpec.heightMm} mm)
              </span>
            </span>
          </div>

          <h1
            className="font-serif text-[clamp(2.1rem,4.1vw,3.45rem)] font-semibold leading-[1.09] tracking-[-0.025em] text-[#1C1A18] dark:text-[#ECEAE5] max-w-[16ch]"
            style={{ textWrap: 'balance' }}
          >
            PDF TO RESPONSIVE BOOK
          </h1>

          {/* Drop zone / staged file panel */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !isExtracting && !stagedFile && onTriggerUpload()}
            role={stagedFile || isExtracting ? undefined : 'button'}
            tabIndex={stagedFile || isExtracting ? undefined : 0}
            aria-label={stagedFile ? undefined : 'Upload PDF, scanned PDF, or Word document'}
            onKeyDown={(e) => {
              if (!isExtracting && !stagedFile && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onTriggerUpload();
              }
            }}
            className={`mt-7 rounded-xl border border-dashed px-6 py-7 text-center transition-all duration-150 ${
              isExtracting || stagedFile ? 'cursor-default' : 'cursor-pointer'
            } ${
              isDragging
                ? 'border-[#1E3A8A] dark:border-[#60A5FA] bg-[#EFF4FF] dark:bg-[#1E293B]'
                : 'border-[#C8C3B8] dark:border-[#3A3D47] bg-white dark:bg-[#1A1C22] hover:border-[#1E3A8A]/70 dark:hover:border-[#60A5FA]/70'
            }`}
          >
            {isExtracting ? (
              <div className="mx-auto max-w-xs py-2">
                <p className="text-[14px] font-medium text-[#1C1A18] dark:text-[#ECEAE5]">
                  {progress?.stage || 'Converting file…'}
                </p>
                <p className="mt-1 font-mono text-[12px] text-[#5F5B54] dark:text-[#A3A09A] tabular-nums">
                  {progress && progress.total > 0
                    ? progress.total === 100
                      ? `${progressPct}%`
                      : `Page ${progress.current} of ${progress.total} · ${progressPct}%`
                    : 'Preparing'}
                </p>
                <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#E9E6DF] dark:bg-[#2D3039]">
                  <div
                    className="h-full bg-[#1E3A8A] dark:bg-[#3B82F6] transition-all duration-200"
                    style={{ width: `${Math.max(8, progressPct)}%` }}
                  />
                </div>
              </div>
            ) : stagedFile ? (
              <div className="flex items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EFF4FF] dark:bg-[#1E2A45] text-[#1E3A8A] dark:text-[#60A5FA]">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold text-[#1C1A18] dark:text-[#ECEAE5]">
                      {stagedFile.name}
                    </p>
                    <p className="font-mono text-[12px] text-[#5F5B54] dark:text-[#A3A09A] tabular-nums">
                      {describeDocumentKind(stagedFile)} · {formatBytes(stagedFile.size)} · {activeSpec.label}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClearStagedFile();
                  }}
                  aria-label="Remove selected file"
                  className="cursor-pointer rounded-lg p-1.5 text-[#5F5B54] dark:text-[#A3A09A] hover:bg-[#F5F4F0] dark:hover:bg-[#282B34] hover:text-[#1C1A18] dark:hover:text-[#ECEAE5] transition-colors shrink-0"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <FileUp className="h-6 w-6 text-[#1E3A8A] dark:text-[#60A5FA] mb-2.5" aria-hidden="true" />
                <p className="text-[15px] font-semibold text-[#1C1A18] dark:text-[#ECEAE5]">
                  Upload File
                </p>
                <p className="mt-1 font-mono text-[11.5px] text-[#5F5B54] dark:text-[#A3A09A] tabular-nums">
                  PDF · Scanned PDF · Word (.doc, .docx, .rtf)
                </p>
              </div>
            )}
          </div>

          {/* Primary action row: Convert PDF + Change Size for Other Devices */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!stagedFile || isExtracting}
              aria-disabled={!stagedFile || isExtracting}
              onClick={onConvert}
              className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-6 py-3 text-[14.5px] font-semibold text-white transition-all duration-150 hover:bg-[#172E6E] dark:hover:bg-[#1D4ED8] disabled:bg-[#DDD9D0] dark:disabled:bg-[#262932] disabled:text-[#736F67] dark:disabled:text-[#7A7770] disabled:hover:bg-[#DDD9D0] dark:disabled:hover:bg-[#262932] disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#121316]"
            >
              <span>Convert PDF to Responsive</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={isExtracting}
              onClick={() => setShowDevicePicker((v) => !v)}
              className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1C1E24] px-4 py-3 text-[13.5px] font-medium text-[#1C1A18] dark:text-[#ECEAE5] transition-colors hover:bg-[#FAF9F6] dark:hover:bg-[#252830] disabled:opacity-50 whitespace-nowrap"
            >
              <FormatGlyph id={selectedFormat} className="h-4 w-4 shrink-0 text-[#5F5B54] dark:text-[#A3A09A]" />
              <span>Change Size for Other Devices</span>
            </button>
          </div>

          {showDevicePicker && (
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-[#E2DFD8] dark:border-[#2E313B] bg-white dark:bg-[#1A1C22] p-2.5 anim-soft-fade">
              {DEVICE_FORMAT_LIST.map((fmt) => {
                const active = fmt.id === selectedFormat;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      onSelectFormat(fmt.id);
                      setShowDevicePicker(false);
                    }}
                    className={`cursor-pointer flex flex-col items-start rounded-lg px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[#EFF4FF] dark:bg-[#1E2A45] text-[#1E3A8A] dark:text-[#93C5FD]'
                        : 'hover:bg-[#F5F4F0] dark:hover:bg-[#252830] text-[#1C1A18] dark:text-[#ECEAE5]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <FormatGlyph id={fmt.id} className="h-3.5 w-3.5 shrink-0" />
                      <span>{fmt.label}</span>
                    </div>
                    <span className="mt-0.5 font-mono text-[11px] text-[#5F5B54] dark:text-[#A3A09A] tabular-nums">
                      {fmt.widthMm}×{fmt.heightMm}mm
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#DC2626]/25 dark:border-[#EF4444]/40 bg-[#FEF2F2] dark:bg-[#2A1719] px-4 py-3 text-[13px] text-[#991B1B] dark:text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="mt-5 flex items-center text-[14px]">
            <button
              type="button"
              onClick={onOpenSample}
              className="cursor-pointer inline-flex items-center gap-2 font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:text-[#172E6E] dark:hover:text-[#BFDBFE] transition-colors whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Open sample book</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right column: Responsive specimen reflecting detected/selected device */}
        <div className="lg:col-span-6 flex flex-col justify-between rounded-2xl border border-[#E2DFD8] dark:border-[#2A2C34] bg-[#ECEAE4]/70 dark:bg-[#191B20] p-5 sm:p-8 min-h-[380px] transition-colors">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Preview device proportion"
              className="inline-flex items-center gap-1 rounded-lg bg-[#E2DFD8]/75 dark:bg-[#242730] p-1"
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
                    className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-[#323642] text-[#1C1A18] dark:text-[#ECEAE5] shadow-sm'
                        : 'text-[#5F5B54] dark:text-[#A3A09A] hover:text-[#1C1A18] dark:hover:text-[#ECEAE5]'
                    }`}
                  >
                    <FormatGlyph id={fmt.id} className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">{fmt.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[12px] text-[#5F5B54] dark:text-[#A3A09A] tabular-nums whitespace-nowrap">
              {activeSpec.widthMm} × {activeSpec.heightMm} mm
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center py-6">
            <div className="relative max-w-full">
              <div
                aria-hidden="true"
                className="absolute -right-[5px] top-[5px] bottom-[-5px] w-full rounded-[2px] border border-[#DBD6CC] dark:border-[#2C2F38] bg-[#EFECE5] dark:bg-[#21232B] transition-all duration-200"
              />
              <div
                aria-hidden="true"
                className="absolute -right-[2.5px] top-[2.5px] bottom-[-2.5px] w-full rounded-[2px] border border-[#E0DCD3] dark:border-[#323540] bg-[#F7F4ED] dark:bg-[#262932] transition-all duration-200"
              />

              <div
                className="relative flex flex-col justify-between rounded-[2px] bg-[#FBF8F1] dark:bg-[#1D1E22] text-[#231F1A] dark:text-[#EAE6DF] book-elevation dark:book-elevation-dark font-serif transition-all duration-200 overflow-hidden max-w-full"
                style={previewFrameStyle}
              >
                <div className="border-b border-[#E4DCCE] dark:border-[#34363C] pb-1.5 text-center text-[9.5px] text-[#6D655A] dark:text-[#9B978F] truncate">
                  The Architecture of Quiet Reading
                </div>

                <div className="my-auto py-3">
                  <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#1C1A18] dark:text-[#ECEAE5] mb-2">
                    Chapter 1: Quiet Pages
                  </p>
                  <p className="text-[10.5px] leading-[1.62] text-[#2D2924] dark:text-[#D9D4CC]">
                    {PREVIEW_TEXT_SAMPLE[0]}
                  </p>
                  {selectedFormat !== 'laptop' && (
                    <p className="mt-2 text-[10.5px] leading-[1.62] text-[#2D2924] dark:text-[#D9D4CC]">
                      {PREVIEW_TEXT_SAMPLE[1]}
                    </p>
                  )}
                </div>

                <div className="text-center font-mono text-[9.5px] text-[#6D655A] dark:text-[#9B978F] tabular-nums">
                  {activeSpec.aspectRatioLabel} · 1 / 12
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-width 4-column Device Size Selector */}
      <section
        id="formats"
        className="border-t border-[#E2DFD8] dark:border-[#2A2C34] pt-10"
      >
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-[24px] font-semibold tracking-[-0.02em] text-[#1C1A18] dark:text-[#ECEAE5]">
            Device Sizes
          </h2>
          {!isManualOverride && (
            <span className="font-mono text-[12px] text-[#5F5B54] dark:text-[#A3A09A]">
              Auto-detected: {DEVICE_FORMAT_LIST.find((f) => f.id === detectedFormat)?.label}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2DFD8] dark:bg-[#2A2C34] border border-[#E2DFD8] dark:border-[#2A2C34] rounded-xl overflow-hidden">
          {DEVICE_FORMAT_LIST.map((fmt) => {
            const isSelected = fmt.id === selectedFormat;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onSelectFormat(fmt.id)}
                className={`cursor-pointer text-left p-5 transition-colors duration-150 flex flex-col justify-between min-h-[116px] ${
                  isSelected
                    ? 'bg-white dark:bg-[#1E2027]'
                    : 'bg-[#FAF9F6] dark:bg-[#16181D] hover:bg-white dark:hover:bg-[#1E2027]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[16px] font-semibold text-[#1C1A18] dark:text-[#ECEAE5]">
                      {fmt.label}
                    </span>
                    <FormatGlyph
                      id={fmt.id}
                      className={`h-4 w-4 shrink-0 ${
                        isSelected
                          ? 'text-[#1E3A8A] dark:text-[#60A5FA]'
                          : 'text-[#78736A] dark:text-[#8E8A83]'
                      }`}
                    />
                  </div>
                  <p className="mt-1 font-mono text-[12px] text-[#5F5B54] dark:text-[#A3A09A] tabular-nums">
                    {fmt.widthMm} × {fmt.heightMm} mm · {fmt.aspectRatioLabel}
                  </p>
                </div>

                <div className="mt-4 text-[12.5px] font-medium">
                  {isSelected ? (
                    <span className="text-[#1E3A8A] dark:text-[#93C5FD]">Selected</span>
                  ) : (
                    <span className="text-[#78736A] dark:text-[#8E8A83]">Select</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
