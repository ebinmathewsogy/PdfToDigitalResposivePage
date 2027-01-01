import { Download, Moon, Sun, Upload } from 'lucide-react';
import type { AppThemeMode, ViewMode } from '@/src/types/document';

interface HeaderProps {
  hasDocument: boolean;
  viewMode: ViewMode;
  onChangeView: (view: ViewMode) => void;
  onTriggerUpload: () => void;
  onReturnHome: () => void;
  onQuickDownload: () => void;
  activeFormatLabel: string;
  themeMode: AppThemeMode;
  onToggleTheme: () => void;
}

export function Header({
  hasDocument,
  viewMode,
  onChangeView,
  onTriggerUpload,
  onReturnHome,
  onQuickDownload,
  activeFormatLabel,
  themeMode,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#E2DFD8] dark:border-[#2A2C34] bg-[#F5F4F0]/92 dark:bg-[#121316]/92 backdrop-blur-md transition-colors">
      <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8">
        {/* Zone 1: Single-element display wordmark */}
        <button
          type="button"
          onClick={onReturnHome}
          className="cursor-pointer font-serif text-[23px] font-semibold tracking-[-0.02em] text-[#1C1A18] dark:text-[#ECEAE5] transition-colors hover:text-[#1E3A8A] dark:hover:text-[#93C5FD] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#121316] rounded"
        >
          Folio
        </button>

        {/* Zone 2: Concise single-line text navigation links */}
        {hasDocument ? (
          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#5F5B54] dark:text-[#A3A09A]"
          >
            <button
              type="button"
              onClick={() => onChangeView('reader')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'reader'
                  ? 'border-[#1E3A8A] dark:border-[#60A5FA] text-[#1C1A18] dark:text-[#ECEAE5]'
                  : 'border-transparent hover:text-[#1C1A18] dark:hover:text-[#ECEAE5]'
              }`}
            >
              Book Reader
            </button>
            <button
              type="button"
              onClick={() => onChangeView('editor')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'editor'
                  ? 'border-[#1E3A8A] dark:border-[#60A5FA] text-[#1C1A18] dark:text-[#ECEAE5]'
                  : 'border-transparent hover:text-[#1C1A18] dark:hover:text-[#ECEAE5]'
              }`}
            >
              Text Editor
            </button>
            <button
              type="button"
              onClick={() => onChangeView('formats')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'formats'
                  ? 'border-[#1E3A8A] dark:border-[#60A5FA] text-[#1C1A18] dark:text-[#ECEAE5]'
                  : 'border-transparent hover:text-[#1C1A18] dark:hover:text-[#ECEAE5]'
              }`}
            >
              Change Size for Other Devices
            </button>
            <button
              type="button"
              onClick={onTriggerUpload}
              className="cursor-pointer py-1 text-[#5F5B54] dark:text-[#A3A09A] transition-colors hover:text-[#1C1A18] dark:hover:text-[#ECEAE5] whitespace-nowrap shrink-0 border-b border-transparent"
            >
              New File
            </button>
          </nav>
        ) : (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#5F5B54] dark:text-[#A3A09A]"
          >
            <a
              href="#upload"
              className="py-1 transition-colors hover:text-[#1C1A18] dark:hover:text-[#ECEAE5] whitespace-nowrap shrink-0"
            >
              Converter
            </a>
            <a
              href="#formats"
              className="py-1 transition-colors hover:text-[#1C1A18] dark:hover:text-[#ECEAE5] whitespace-nowrap shrink-0"
            >
              Device Sizes
            </a>
          </nav>
        )}

        {/* Zone 3: Theme switch + primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#DBD7CE] dark:border-[#343742] bg-white dark:bg-[#1C1E24] px-3 py-2 text-[13px] font-medium text-[#1C1A18] dark:text-[#ECEAE5] transition-colors hover:bg-[#FAF9F6] dark:hover:bg-[#252830] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
          >
            {themeMode === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 shrink-0 text-[#1E3A8A]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {hasDocument ? (
            <button
              type="button"
              onClick={onQuickDownload}
              className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3.5 sm:px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#121316]"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Download {activeFormatLabel} PDF</span>
              <span className="sm:hidden">Download</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="cursor-pointer inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3.5 sm:px-4 py-2 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#121316]"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Upload File</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
