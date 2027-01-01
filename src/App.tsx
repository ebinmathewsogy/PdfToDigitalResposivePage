import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { BookReader } from '@/src/components/BookReader';
import { ExportPanel } from '@/src/components/ExportPanel';
import { Header } from '@/src/components/Header';
import { TextEditor } from '@/src/components/TextEditor';
import { UploadView } from '@/src/components/UploadView';
import { DEVICE_FORMATS, DEVICE_FORMAT_LIST } from '@/src/lib/deviceFormats';
import { exportResponsivePdf } from '@/src/lib/pdfExporter';
import { extractPdfToDocument } from '@/src/lib/pdfExtractor';
import { SAMPLE_DOCUMENT } from '@/src/lib/sampleDocument';
import { paginateDocument } from '@/src/lib/textPaginator';
import type {
  BookSettings,
  DeviceFormatId,
  ParsedDocument,
  ViewMode,
} from '@/src/types/document';

const STORAGE_KEY = 'folio.reader.settings.v1';

const DEFAULT_SETTINGS: BookSettings = {
  formatId: 'tablet',
  spreadMode: true,
  paperTheme: 'paper',
  fontFamily: 'serif',
  fontScale: 'standard',
  marginScale: 'balanced',
  showRunningHeader: true,
  showPageNumbers: true,
  includeCoverPage: true,
  justifyText: false,
};

function loadInitialSettings(): BookSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BookSettings> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;
    const formatId =
      parsed.formatId && parsed.formatId in DEVICE_FORMATS
        ? parsed.formatId
        : DEFAULT_SETTINGS.formatId;
    const paperTheme =
      parsed.paperTheme === 'white' || parsed.paperTheme === 'paper' || parsed.paperTheme === 'night'
        ? parsed.paperTheme
        : DEFAULT_SETTINGS.paperTheme;
    const fontFamily =
      parsed.fontFamily === 'serif' || parsed.fontFamily === 'sans'
        ? parsed.fontFamily
        : DEFAULT_SETTINGS.fontFamily;
    return { ...DEFAULT_SETTINGS, ...parsed, formatId, paperTheme, fontFamily };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<BookSettings>(loadInitialSettings);
  const [activeDoc, setActiveDoc] = useState<ParsedDocument | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('reader');
  const [currentPageIndex, setCurrentPageIndex] = useState(0);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{ current: number; total: number } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persist reader preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Clean up toast timer
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const updateSettings = useCallback((patch: Partial<BookSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const triggerUpload = useCallback(() => {
    setErrorMessage(null);
    fileInputRef.current?.click();
  }, []);

  const processPdfFile = useCallback(
    async (file: File) => {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        setErrorMessage('Please choose a valid .pdf file.');
        return;
      }

      setErrorMessage(null);
      setIsExtracting(true);
      setExtractProgress(null);

      try {
        const parsed = await extractPdfToDocument(file, (current, total) => {
          setExtractProgress({ current, total });
        });
        setActiveDoc(parsed);
        setCurrentPageIndex(0);
        setViewMode('reader');
        showToast(
          `Extracted ${parsed.sourcePageCount} page${parsed.sourcePageCount === 1 ? '' : 's'} into digital book format.`
        );
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to read this PDF file. Please try another document.';
        setErrorMessage(msg);
      } finally {
        setIsExtracting(false);
        setExtractProgress(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [showToast]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
  };

  const handleOpenSample = useCallback(() => {
    setErrorMessage(null);
    setActiveDoc({ ...SAMPLE_DOCUMENT, blocks: SAMPLE_DOCUMENT.blocks.map((b) => ({ ...b })) });
    setCurrentPageIndex(0);
    setViewMode('reader');
  }, []);

  const handleReturnHome = useCallback(() => {
    setActiveDoc(null);
    setViewMode('reader');
    setErrorMessage(null);
  }, []);

  const handleDownloadFormat = useCallback(
    (formatId: DeviceFormatId) => {
      if (!activeDoc) return;
      void (async () => {
        try {
          const result = await exportResponsivePdf(activeDoc, settings, formatId);
          const label = DEVICE_FORMATS[formatId].label;
          showToast(`Downloaded ${result.fileName} (${label} · ${result.pageCount} pages).`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'PDF generation failed.';
          showToast(msg);
        }
      })();
    },
    [activeDoc, settings, showToast]
  );

  const handleDownloadAll = useCallback(() => {
    if (!activeDoc) return;
    DEVICE_FORMAT_LIST.forEach((fmt, idx) => {
      window.setTimeout(() => {
        void exportResponsivePdf(activeDoc, settings, fmt.id).catch(() => {
          // Continue exporting remaining formats
        });
      }, idx * 280);
    });
    showToast('Downloading Phone, Tablet, Laptop, and Mac PDF editions.');
  }, [activeDoc, settings, showToast]);

  // Reflow active document into exact book pages for the chosen device size & typography
  const pagination = useMemo(() => {
    if (!activeDoc) return null;
    return paginateDocument(activeDoc, settings);
  }, [activeDoc, settings]);

  const activeFormatSpec = DEVICE_FORMATS[settings.formatId];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F4F0] text-[#1C1A18]">
      {/* Hidden native PDF picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Choose a PDF file to convert"
      />

      <Header
        hasDocument={Boolean(activeDoc)}
        viewMode={viewMode}
        onChangeView={setViewMode}
        onTriggerUpload={triggerUpload}
        onReturnHome={handleReturnHome}
        onQuickDownload={() => handleDownloadFormat(settings.formatId)}
        activeFormatLabel={activeFormatSpec.label}
      />

      {/* Mobile workspace tabs (static, scrolls naturally below sticky header) */}
      {activeDoc && (
        <div className="md:hidden border-b border-[#E2DFD8] bg-[#FAF9F6]">
          <nav
            aria-label="Mobile workspace navigation"
            className="mx-auto flex max-w-[1320px] items-center gap-1 px-4 py-2 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setViewMode('reader')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 ${
                viewMode === 'reader'
                  ? 'bg-white text-[#1C1A18] shadow-sm'
                  : 'text-[#5F5B54]'
              }`}
            >
              Book Reader
            </button>
            <button
              type="button"
              onClick={() => setViewMode('editor')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 ${
                viewMode === 'editor'
                  ? 'bg-white text-[#1C1A18] shadow-sm'
                  : 'text-[#5F5B54]'
              }`}
            >
              Text Editor
            </button>
            <button
              type="button"
              onClick={() => setViewMode('formats')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 ${
                viewMode === 'formats'
                  ? 'bg-white text-[#1C1A18] shadow-sm'
                  : 'text-[#5F5B54]'
              }`}
            >
              Device Sizes
            </button>
            <button
              type="button"
              onClick={triggerUpload}
              className="cursor-pointer rounded-md px-3 py-1.5 text-[13px] font-medium text-[#5F5B54] whitespace-nowrap shrink-0"
            >
              New PDF
            </button>
          </nav>
        </div>
      )}

      {/* Active Screen */}
      <div className="flex-1">
        {!activeDoc || !pagination ? (
          <UploadView
            selectedFormat={settings.formatId}
            onSelectFormat={(id) =>
              updateSettings({
                formatId: id,
                spreadMode: id === 'phone' ? false : id === 'tablet',
              })
            }
            onFileSelected={(file) => void processPdfFile(file)}
            onOpenSample={handleOpenSample}
            isExtracting={isExtracting}
            progress={extractProgress}
            errorMessage={errorMessage}
            onTriggerUpload={triggerUpload}
          />
        ) : viewMode === 'reader' ? (
          <BookReader
            doc={activeDoc}
            pagination={pagination}
            settings={settings}
            onUpdateSettings={updateSettings}
            onDownloadFormat={handleDownloadFormat}
            onChangeView={setViewMode}
            currentPageIndex={currentPageIndex}
            onChangePageIndex={setCurrentPageIndex}
          />
        ) : viewMode === 'editor' ? (
          <TextEditor
            doc={activeDoc}
            onUpdateDocument={setActiveDoc}
            onChangeView={setViewMode}
            onNotify={showToast}
          />
        ) : (
          <ExportPanel
            doc={activeDoc}
            settings={settings}
            onUpdateSettings={updateSettings}
            onDownloadFormat={handleDownloadFormat}
            onDownloadAll={handleDownloadAll}
            onChangeView={setViewMode}
            onNotify={showToast}
          />
        )}
      </div>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E2DFD8] bg-[#F5F4F0] py-6">
        <div className="mx-auto flex max-w-[1320px] flex-col sm:flex-row items-center justify-between gap-2 px-5 sm:px-8 text-[12.5px] text-[#5F5B54]">
          <span>Folio · PDF to digital text &amp; responsive book editions</span>
          <span className="font-mono tabular-nums">
            Phone · Tablet · Laptop · Mac
          </span>
        </div>
      </footer>

      {/* Transient download / action confirmation toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-[#1C1A18] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg anim-soft-fade whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
