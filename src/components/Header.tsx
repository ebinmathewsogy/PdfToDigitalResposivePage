import { Download, Upload } from 'lucide-react';
import type { ViewMode } from '@/src/types/document';

interface HeaderProps {
  hasDocument: boolean;
  viewMode: ViewMode;
  onChangeView: (view: ViewMode) => void;
  onTriggerUpload: () => void;
  onReturnHome: () => void;
  onQuickDownload: () => void;
  activeFormatLabel: string;
}

export function Header({
  hasDocument,
  viewMode,
  onChangeView,
  onTriggerUpload,
  onReturnHome,
  onQuickDownload,
  activeFormatLabel,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#E2DFD8] bg-[#F5F4F0]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-8 px-5 sm:px-8">
        {/* Zone 1: Single-element display wordmark */}
        <button
          type="button"
          onClick={onReturnHome}
          className="cursor-pointer font-serif text-[23px] font-semibold tracking-[-0.02em] text-[#1C1A18] transition-colors hover:text-[#1E3A8A] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 rounded"
        >
          Folio
        </button>

        {/* Zone 2: Concise single-line text navigation links */}
        {hasDocument ? (
          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#5F5B54]"
          >
            <button
              type="button"
              onClick={() => onChangeView('reader')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'reader'
                  ? 'border-[#1E3A8A] text-[#1C1A18]'
                  : 'border-transparent hover:text-[#1C1A18]'
              }`}
            >
              Book Reader
            </button>
            <button
              type="button"
              onClick={() => onChangeView('editor')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'editor'
                  ? 'border-[#1E3A8A] text-[#1C1A18]'
                  : 'border-transparent hover:text-[#1C1A18]'
              }`}
            >
              Text Editor
            </button>
            <button
              type="button"
              onClick={() => onChangeView('formats')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'formats'
                  ? 'border-[#1E3A8A] text-[#1C1A18]'
                  : 'border-transparent hover:text-[#1C1A18]'
              }`}
            >
              Device Sizes
            </button>
            <button
              type="button"
              onClick={onTriggerUpload}
              className="cursor-pointer py-1 text-[#5F5B54] transition-colors hover:text-[#1C1A18] whitespace-nowrap shrink-0 border-b border-transparent"
            >
              New PDF
            </button>
          </nav>
        ) : (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#5F5B54]"
          >
            <a
              href="#upload"
              className="py-1 transition-colors hover:text-[#1C1A18] whitespace-nowrap shrink-0"
            >
              Converter
            </a>
            <a
              href="#formats"
              className="py-1 transition-colors hover:text-[#1C1A18] whitespace-nowrap shrink-0"
            >
              Device Sizes
            </a>
            <a
              href="#process"
              className="py-1 transition-colors hover:text-[#1C1A18] whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>
        )}

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          {hasDocument ? (
            <button
              type="button"
              onClick={onQuickDownload}
              className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Download {activeFormatLabel} PDF</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Upload PDF</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
