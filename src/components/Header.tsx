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
    <header className="sticky top-0 z-40 border-b border-[#D8D1C4] dark:border-[#2C2722] bg-[#F4F1EA] dark:bg-[#141210] transition-colors">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8">
        {/* Masthead wordmark */}
        <button
          type="button"
          onClick={onReturnHome}
          className="cursor-pointer font-serif text-[25px] font-semibold tracking-[-0.03em] text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:text-[#8B2E1B] dark:hover:text-[#D47254] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
        >
          Folio<span className="text-[#8B2E1B] dark:text-[#D47254]">.</span>
        </button>

        {/* Quiet editorial navigation */}
        {hasDocument ? (
          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-[#625B52] dark:text-[#A49B8F]"
          >
            <button
              type="button"
              onClick={() => onChangeView('reader')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'reader'
                  ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                  : 'border-transparent hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
              }`}
            >
              Book Reader
            </button>
            <button
              type="button"
              onClick={() => onChangeView('editor')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'editor'
                  ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                  : 'border-transparent hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
              }`}
            >
              Text Editor
            </button>
            <button
              type="button"
              onClick={() => onChangeView('formats')}
              className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 border-b ${
                viewMode === 'formats'
                  ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                  : 'border-transparent hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
              }`}
            >
              Change Size for Other Devices
            </button>
            <button
              type="button"
              onClick={onTriggerUpload}
              className="cursor-pointer py-1 text-[#625B52] dark:text-[#A49B8F] transition-colors hover:text-[#1B1815] dark:hover:text-[#EDE7DC] whitespace-nowrap shrink-0 border-b border-transparent"
            >
              Add New
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="cursor-pointer py-1 text-[#625B52] dark:text-[#A49B8F] transition-colors hover:text-[#1B1815] dark:hover:text-[#EDE7DC] whitespace-nowrap shrink-0 border-b border-transparent"
            >
              Try Another
            </button>
          </nav>
        ) : (
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-[13.5px] font-medium text-[#625B52] dark:text-[#A49B8F]"
          >
            <a
              href="#upload"
              className="py-1 transition-colors hover:text-[#1B1815] dark:hover:text-[#EDE7DC] whitespace-nowrap shrink-0"
            >
              Converter
            </a>
            <a
              href="#formats"
              className="py-1 transition-colors hover:text-[#1B1815] dark:hover:text-[#EDE7DC] whitespace-nowrap shrink-0"
            >
              Specifications
            </a>
          </nav>
        )}

        {/* Theme switch + primary press action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#CBC2B2] dark:border-[#3B352F] bg-transparent px-3 py-1.5 text-[12.5px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:bg-[#EAE5DA] dark:hover:bg-[#221E1A] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
          >
            {themeMode === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 shrink-0 text-[#D47254]" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 shrink-0 text-[#625B52]" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          {hasDocument ? (
            <button
              type="button"
              onClick={onQuickDownload}
              className="cursor-pointer inline-flex items-center gap-2 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-3.5 sm:px-4 py-2 text-[12.5px] font-medium text-[#F4F1EA] dark:text-[#141210] transition-colors duration-150 hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Download {activeFormatLabel} PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onTriggerUpload}
              className="cursor-pointer inline-flex items-center gap-2 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-3.5 sm:px-4 py-2 text-[12.5px] font-medium text-[#F4F1EA] dark:text-[#141210] transition-colors duration-150 hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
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
