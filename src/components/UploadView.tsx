import { useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  FileText,
  Upload,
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

const PREVIEW_TEXT_SAMPLE = [
  'Set directly for the screen in your hand, every sentence settles into a comfortable measure without pinching or zooming across fixed margins.',
  'Hyphenated line breaks rejoin cleanly, figures and equations remain in reading order, and each page turns at a quiet, unhurried pace.',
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
      ? { width: '188px', height: '342px', padding: '24px 18px' }
      : selectedFormat === 'tablet'
        ? { width: '264px', height: '332px', padding: '28px 24px' }
        : selectedFormat === 'laptop'
          ? { width: '364px', height: '232px', padding: '24px 36px' }
          : { width: '396px', height: '248px', padding: '26px 42px' };

  const progressPct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <main className="mx-auto max-w-[1320px] px-4 sm:px-8 pb-20 anim-page-enter">
      {/* Editorial Asymmetric Press Layout — separated by a crisp hairline rule instead of SaaS cards */}
      <section
        id="upload"
        className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#D8D1C4] dark:border-[#2C2722]"
      >
        {/* Left Column: Press Desk */}
        <div className="lg:col-span-6 flex flex-col justify-between py-10 sm:py-14 lg:pr-12 lg:border-r lg:border-[#D8D1C4] lg:dark:border-[#2C2722]">
          <div>
            {/* Quiet typographic device line */}
            <p className="font-serif italic text-[15px] text-[#625B52] dark:text-[#A49B8F] mb-5">
              {isManualOverride ? 'Selected format' : 'Fitted for your'}{' '}
              <span className="not-italic font-sans font-semibold text-[#8B2E1B] dark:text-[#D47254]">
                {activeSpec.label}
              </span>{' '}
              <span className="not-italic font-mono text-[12px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                ({activeSpec.widthMm} × {activeSpec.heightMm} mm)
              </span>
            </p>

            {/* Monumental Editorial Headline */}
            <h1
              className="font-serif text-[clamp(2.35rem,4.4vw,3.85rem)] font-semibold leading-[1.03] tracking-[-0.032em] text-[#1B1815] dark:text-[#EDE7DC] max-w-[14ch]"
              style={{ textWrap: 'balance' }}
            >
              PDF TO RESPONSIVE BOOK
            </h1>

            <div className="mt-7 h-px w-16 bg-[#8B2E1B] dark:bg-[#D47254]" aria-hidden="true" />

            {/* Tactile Proof-Sheet Upload Folio with corner crop marks */}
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
              className={`crop-frame mt-8 rounded-[2px] border px-6 py-8 transition-colors duration-150 ${
                isExtracting || stagedFile ? 'cursor-default' : 'cursor-pointer'
              } ${
                isDragging
                  ? 'border-[#8B2E1B] dark:border-[#D47254] bg-[#EDE5DC] dark:bg-[#231D18]'
                  : 'border-[#CBC2B2] dark:border-[#3A332D] bg-[#FAF8F3]/80 dark:bg-[#1B1815] hover:border-[#1B1815] dark:hover:border-[#EDE7DC]'
              }`}
            >
              {/* Print registration corner crop marks */}
              <span className="crop-mark top-1.5 left-1.5 border-t border-l" aria-hidden="true" />
              <span className="crop-mark top-1.5 right-1.5 border-t border-r" aria-hidden="true" />
              <span className="crop-mark bottom-1.5 left-1.5 border-b border-l" aria-hidden="true" />
              <span className="crop-mark bottom-1.5 right-1.5 border-b border-r" aria-hidden="true" />

              {isExtracting ? (
                <div className="mx-auto max-w-xs py-2 text-center">
                  <p className="font-serif text-[16px] text-[#1B1815] dark:text-[#EDE7DC]">
                    {progress?.stage || 'Typesetting document…'}
                  </p>
                  <p className="mt-1 font-mono text-[11.5px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                    {progress && progress.total > 0
                      ? progress.total === 100
                        ? `${progressPct}%`
                        : `Page ${progress.current} of ${progress.total} · ${progressPct}%`
                      : 'Preparing'}
                  </p>
                  <div className="mt-4 h-[2px] w-full overflow-hidden bg-[#DDD5C7] dark:bg-[#352F29]">
                    <div
                      className="h-full bg-[#8B2E1B] dark:bg-[#D47254] transition-all duration-200"
                      style={{ width: `${Math.max(8, progressPct)}%` }}
                    />
                  </div>
                </div>
              ) : stagedFile ? (
                <div className="flex items-center justify-between gap-4 text-left">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <FileText className="h-5 w-5 shrink-0 text-[#8B2E1B] dark:text-[#D47254]" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-serif text-[16.5px] font-medium text-[#1B1815] dark:text-[#EDE7DC]">
                        {stagedFile.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11.5px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                        {describeDocumentKind(stagedFile)} · {formatBytes(stagedFile.size)} · Ready for {activeSpec.label}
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
                    className="cursor-pointer p-1.5 text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC] transition-colors shrink-0"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4 text-center sm:text-left">
                  <div>
                    <p className="font-serif text-[18px] font-medium text-[#1B1815] dark:text-[#EDE7DC]">
                      Drop a file here, or click to browse
                    </p>
                    <p className="mt-1.5 font-mono text-[11.5px] text-[#625B52] dark:text-[#A49B8F]">
                      PDF · Scanned PDF · Word (.doc, .docx, .rtf)
                    </p>
                  </div>
                  <Upload className="h-5 w-5 shrink-0 text-[#8B2E1B] dark:text-[#D47254] sm:mt-1" aria-hidden="true" />
                </div>
              )}
            </div>

            {/* Primary press actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!stagedFile || isExtracting}
                aria-disabled={!stagedFile || isExtracting}
                onClick={onConvert}
                className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-6 py-3 text-[13.5px] font-semibold tracking-[0.01em] text-[#F4F1EA] dark:text-[#141210] transition-colors duration-150 hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] disabled:bg-[#DFD9CE] dark:disabled:bg-[#2A2520] disabled:text-[#7D756A] dark:disabled:text-[#70675D] disabled:hover:bg-[#DFD9CE] dark:disabled:hover:bg-[#2A2520] disabled:cursor-not-allowed whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
              >
                <span>Convert PDF to Responsive</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={isExtracting}
                onClick={() => setShowDevicePicker((v) => !v)}
                className="cursor-pointer inline-flex items-center justify-center rounded-[3px] border border-[#C6BDAE] dark:border-[#3D3730] bg-transparent px-4 py-3 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:bg-[#EAE5DA] dark:hover:bg-[#221E1A] disabled:opacity-50 whitespace-nowrap"
              >
                Change Size for Other Devices
              </button>
            </div>

            {showDevicePicker && (
              <div className="mt-4 border-t border-b border-[#D8D1C4] dark:border-[#2C2722] py-3 flex flex-wrap items-center gap-x-6 gap-y-2 anim-soft-fade">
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
                      className={`cursor-pointer inline-flex items-baseline gap-1.5 py-1 border-b text-[13.5px] transition-colors ${
                        active
                          ? 'border-[#8B2E1B] dark:border-[#D47254] font-semibold text-[#1B1815] dark:text-[#EDE7DC]'
                          : 'border-transparent text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                      }`}
                    >
                      <span>{fmt.label}</span>
                      <span className="font-mono text-[11px] tabular-nums">
                        {fmt.widthMm}×{fmt.heightMm}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 border-l-2 border-[#9B2226] dark:border-[#E76F51] bg-[#FBF2F0] dark:bg-[#281A17] px-4 py-3 text-[13px] text-[#7D1D1D] dark:text-[#F4B6A8]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          <div className="mt-8 pt-4 border-t border-[#E4DEC9] dark:border-[#24201C] flex items-center justify-between text-[13.5px]">
            <button
              type="button"
              onClick={onOpenSample}
              className="cursor-pointer group inline-flex items-center gap-1.5 font-medium text-[#1B1815] dark:text-[#EDE7DC] hover:text-[#8B2E1B] dark:hover:text-[#D47254] transition-colors whitespace-nowrap"
            >
              <span className="border-b border-[#CBC2B2] dark:border-[#3D3730] group-hover:border-[#8B2E1B] dark:group-hover:border-[#D47254] pb-0.5">
                Read the sample edition
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Column: Open Print Specimen Desk (no floating SaaS rounded box) */}
        <div className="lg:col-span-6 flex flex-col justify-between py-10 sm:py-14 lg:pl-12">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E0DACD] dark:border-[#292420] pb-3">
            <div
              role="tablist"
              aria-label="Preview device proportion"
              className="flex items-center gap-5 sm:gap-6"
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
                    className={`cursor-pointer pb-3 -mb-[13px] border-b text-[13px] transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#8B2E1B] dark:border-[#D47254] font-semibold text-[#1B1815] dark:text-[#EDE7DC]'
                        : 'border-transparent text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[11.5px] text-[#625B52] dark:text-[#A49B8F] tabular-nums whitespace-nowrap">
              {activeSpec.widthMm} × {activeSpec.heightMm} mm
            </span>
          </div>

          {/* Physical stacked paper specimen */}
          <div className="flex flex-1 items-center justify-center py-10 sm:py-12">
            <div className="relative max-w-full">
              {/* Underlying stacked leaves */}
              <div
                aria-hidden="true"
                className="absolute -right-[7px] top-[7px] bottom-[-7px] w-full rounded-[1px] border border-[#D4CCC0] dark:border-[#2E2924] bg-[#ECE6DA] dark:bg-[#1E1B18] transition-all duration-300"
              />
              <div
                aria-hidden="true"
                className="absolute -right-[3.5px] top-[3.5px] bottom-[-3.5px] w-full rounded-[1px] border border-[#DDD6C9] dark:border-[#342F2A] bg-[#F5F0E6] dark:bg-[#23201C] transition-all duration-300"
              />

              {/* Top printed leaf */}
              <div
                className="relative flex flex-col justify-between rounded-[1px] bg-[#FCF9F2] dark:bg-[#1D1A17] text-[#211D19] dark:text-[#EDE7DC] book-elevation dark:book-elevation-dark font-serif transition-all duration-300 overflow-hidden max-w-full border border-[#E5DEC9]/80 dark:border-[#35302B]"
                style={previewFrameStyle}
              >
                <div className="border-b border-[#E4DCCE] dark:border-[#34302A] pb-1.5 flex items-center justify-between text-[9px] text-[#70675B] dark:text-[#A49B8F] tracking-[0.04em] uppercase font-sans">
                  <span className="truncate">Folio Specimen</span>
                  <span className="tabular-nums shrink-0">{activeSpec.label}</span>
                </div>

                <div className="my-auto py-3">
                  <p className="font-serif italic text-[10.5px] text-[#8B2E1B] dark:text-[#D47254] mb-1">
                    Chapter I
                  </p>
                  <p className="text-[14px] font-semibold tracking-[-0.015em] text-[#1B1815] dark:text-[#EDE7DC] mb-2">
                    On Quiet Reading
                  </p>
                  <p className="text-[10.5px] leading-[1.66] text-[#2C2722] dark:text-[#DBD4C9]">
                    {PREVIEW_TEXT_SAMPLE[0]}
                  </p>
                  {selectedFormat !== 'laptop' && (
                    <p className="mt-2 text-[10.5px] leading-[1.66] text-[#2C2722] dark:text-[#DBD4C9]">
                      {PREVIEW_TEXT_SAMPLE[1]}
                    </p>
                  )}
                </div>

                <div className="text-center font-serif italic text-[10px] text-[#70675B] dark:text-[#A49B8F] tabular-nums">
                  — 1 —
                </div>
              </div>
            </div>
          </div>

          <p className="text-center font-mono text-[11px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
            Aspect ratio {activeSpec.aspectRatioLabel} · {activeSpec.orientation}
          </p>
        </div>
      </section>

      {/* Authentic Print Specification Ledger (replaces generic 4-card AI bento grid) */}
      <section id="formats" className="pt-12">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-[26px] font-semibold tracking-[-0.02em] text-[#1B1815] dark:text-[#EDE7DC]">
            Format Editions
          </h2>
          {!isManualOverride && (
            <span className="font-serif italic text-[14px] text-[#625B52] dark:text-[#A49B8F]">
              Detected: {DEVICE_FORMAT_LIST.find((f) => f.id === detectedFormat)?.label}
            </span>
          )}
        </div>

        <div className="border-t border-[#1B1815] dark:border-[#EDE7DC]">
          {DEVICE_FORMAT_LIST.map((fmt, idx) => {
            const isSelected = fmt.id === selectedFormat;
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onSelectFormat(fmt.id)}
                className={`cursor-pointer w-full grid grid-cols-12 items-center gap-3 py-4 px-2 sm:px-3 border-b border-[#D8D1C4] dark:border-[#2C2722] text-left transition-colors ${
                  isSelected
                    ? 'bg-[#EAE4D9]/70 dark:bg-[#1E1A16]'
                    : 'hover:bg-[#ECE7DD]/50 dark:hover:bg-[#191613]'
                }`}
              >
                <span className="col-span-2 sm:col-span-1 font-mono text-[12px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                  0{idx + 1}
                </span>
                <span className="col-span-5 sm:col-span-3 font-serif text-[19px] font-semibold text-[#1B1815] dark:text-[#EDE7DC]">
                  {fmt.label}
                </span>
                <span className="hidden sm:block sm:col-span-3 font-mono text-[12.5px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                  {fmt.widthMm} × {fmt.heightMm} mm
                </span>
                <span className="hidden sm:block sm:col-span-3 font-mono text-[12px] text-[#625B52] dark:text-[#A49B8F] capitalize">
                  {fmt.orientation} · {fmt.aspectRatioLabel}
                </span>
                <span className="col-span-5 sm:col-span-2 text-right text-[12.5px] font-medium">
                  {isSelected ? (
                    <span className="text-[#8B2E1B] dark:text-[#D47254]">Active</span>
                  ) : (
                    <span className="text-[#625B52] dark:text-[#A49B8F]">Choose</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
