import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { BookReader } from '@/src/components/BookReader';
import { ExportPanel } from '@/src/components/ExportPanel';
import { Header } from '@/src/components/Header';
import { TextEditor } from '@/src/components/TextEditor';
import { UploadView } from '@/src/components/UploadView';
import { detectUserDevice } from '@/src/lib/detectDevice';
import { DEVICE_FORMATS, DEVICE_FORMAT_LIST } from '@/src/lib/deviceFormats';
import {
  ACCEPT_DOCUMENT_TYPES,
  describeDocumentKind,
  extractAnyDocument,
  isSupportedDocumentFile,
  type ExtractProgress,
} from '@/src/lib/documentExtractor';
import { exportResponsivePdf } from '@/src/lib/pdfExporter';
import { SAMPLE_DOCUMENT } from '@/src/lib/sampleDocument';
import { paginateDocument } from '@/src/lib/textPaginator';
import type {
  AppThemeMode,
  BookSettings,
  DeviceFormatId,
  ParsedDocument,
  ViewMode,
} from '@/src/types/document';

const STORAGE_KEY = 'folio.reader.settings.v1';
const THEME_STORAGE_KEY = 'folio.theme.v1';

function loadInitialTheme(): AppThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage / matchMedia errors
  }
  return 'light';
}

function loadInitialSettings(
  detectedFormat: DeviceFormatId,
  initialTheme: AppThemeMode
): BookSettings {
  const base: BookSettings = {
    formatId: detectedFormat,
    spreadMode: false,
    paperTheme: initialTheme === 'dark' ? 'night' : 'paper',
    fontFamily: 'serif',
    fontScale: 'standard',
    marginScale: 'balanced',
    showRunningHeader: true,
    showPageNumbers: true,
    includeCoverPage: true,
    justifyText: false,
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<BookSettings> | null;
    if (!parsed || typeof parsed !== 'object') return base;
    const paperTheme =
      initialTheme === 'dark'
        ? 'night'
        : parsed.paperTheme === 'white' || parsed.paperTheme === 'paper'
          ? parsed.paperTheme
          : 'paper';
    const fontFamily =
      parsed.fontFamily === 'serif' || parsed.fontFamily === 'sans'
        ? parsed.fontFamily
        : base.fontFamily;
    // Always start with the auto-detected device format on fresh visit
    return {
      ...base,
      ...parsed,
      formatId: detectedFormat,
      spreadMode: false,
      paperTheme,
      fontFamily,
    };
  } catch {
    return base;
  }
}

export default function App() {
  const initialDeviceRef = useRef<{ formatId: DeviceFormatId; label: string } | null>(null);
  if (!initialDeviceRef.current) {
    initialDeviceRef.current = detectUserDevice();
  }

  const [themeMode, setThemeMode] = useState<AppThemeMode>(loadInitialTheme);
  const [detectedFormat, setDetectedFormat] = useState<DeviceFormatId>(
    initialDeviceRef.current.formatId
  );
  const [isManualOverride, setIsManualOverride] = useState(false);

  const [settings, setSettings] = useState<BookSettings>(() =>
    loadInitialSettings(initialDeviceRef.current!.formatId, loadInitialTheme())
  );
  const [activeDoc, setActiveDoc] = useState<ParsedDocument | null>(null);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('reader');
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [isReaderFullscreen, setIsReaderFullscreen] = useState(false);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState<ExtractProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync Tailwind dark class and persist theme choice
  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [themeMode]);

  // Persist reader preferences locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Automatically track device size changes while user hasn't manually overridden
  useEffect(() => {
    const handleResize = () => {
      const next = detectUserDevice();
      setDetectedFormat(next.formatId);
      if (!isManualOverride) {
        setSettings((prev) =>
          prev.formatId === next.formatId ? prev : { ...prev, formatId: next.formatId }
        );
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isManualOverride]);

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
    }, 3200);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<BookSettings>) => {
      if (patch.formatId) {
        setIsManualOverride(true);
      }
      // If user explicitly picks a light paper tone while in Dark Mode, switch app theme to light
      if (patch.paperTheme === 'white' || patch.paperTheme === 'paper') {
        setThemeMode('light');
      } else if (patch.paperTheme === 'night') {
        setThemeMode('dark');
      }
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleToggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: AppThemeMode = prev === 'dark' ? 'light' : 'dark';
      setSettings((s) => {
        if (next === 'dark' && (s.paperTheme === 'white' || s.paperTheme === 'paper')) {
          return { ...s, paperTheme: 'night' };
        }
        if (next === 'light' && s.paperTheme === 'night') {
          return { ...s, paperTheme: 'paper' };
        }
        return s;
      });
      return next;
    });
  }, []);

  const handleSelectFormat = useCallback((id: DeviceFormatId) => {
    setIsManualOverride(true);
    setSettings((prev) => ({
      ...prev,
      formatId: id,
      spreadMode: id === 'phone' ? false : prev.spreadMode,
    }));
  }, []);

  const handleResetToDetectedDevice = useCallback(() => {
    const detected = detectUserDevice();
    setDetectedFormat(detected.formatId);
    setIsManualOverride(false);
    setSettings((prev) => ({
      ...prev,
      formatId: detected.formatId,
      spreadMode: false,
    }));
  }, []);

  const triggerUpload = useCallback(() => {
    setErrorMessage(null);
    fileInputRef.current?.click();
  }, []);

  const handleStageFile = useCallback((file: File) => {
    if (!isSupportedDocumentFile(file)) {
      setErrorMessage(
        'Please choose a PDF, scanned PDF, Word file (.doc, .docx, .rtf), or text file. Image files (JPEG, PNG) are not accepted.'
      );
      return;
    }
    setErrorMessage(null);
    setStagedFile(file);
  }, []);

  const handleClearStagedFile = useCallback(() => {
    setStagedFile(null);
    setErrorMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const processDocumentFile = useCallback(
    async (file: File) => {
      if (!isSupportedDocumentFile(file)) {
        setErrorMessage(
          'Please choose a PDF, scanned PDF, Word file (.doc, .docx, .rtf), or text file. Image files (JPEG, PNG) are not accepted.'
        );
        return;
      }

      const targetFormat = isManualOverride ? settings.formatId : detectUserDevice().formatId;
      if (!isManualOverride) {
        setDetectedFormat(targetFormat);
        setSettings((prev) => ({ ...prev, formatId: targetFormat, spreadMode: false }));
      }

      setErrorMessage(null);
      setIsExtracting(true);
      setExtractProgress({ current: 0, total: 100, stage: `Opening ${describeDocumentKind(file)}…` });

      try {
        const parsed = await extractAnyDocument(file, (prog) => {
          setExtractProgress(prog);
        });
        setActiveDoc(parsed);
        setStagedFile(null);
        setCurrentPageIndex(0);
        setViewMode('reader');
        setIsReaderFullscreen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });

        const extras: string[] = [];
        if (parsed.imageCount && parsed.imageCount > 0) {
          extras.push(`${parsed.imageCount} image${parsed.imageCount === 1 ? '' : 's'}`);
        }
        if (parsed.equationCount && parsed.equationCount > 0) {
          extras.push(`${parsed.equationCount} equation${parsed.equationCount === 1 ? '' : 's'}`);
        }
        const extraText = extras.length > 0 ? ` · ${extras.join(', ')}` : '';
        showToast(
          `Converted ${parsed.sourcePageCount} page${parsed.sourcePageCount === 1 ? '' : 's'} for ${DEVICE_FORMATS[targetFormat].label}${extraText}.`
        );
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to read this file. Please try another document.';
        setErrorMessage(msg);
      } finally {
        setIsExtracting(false);
        setExtractProgress(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [isManualOverride, settings.formatId, showToast]
  );

  const handleConvertStaged = useCallback(() => {
    if (!stagedFile) {
      triggerUpload();
      return;
    }
    void processDocumentFile(stagedFile);
  }, [stagedFile, processDocumentFile, triggerUpload]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (activeDoc) {
      // Already reading a book: convert the new document straight away and open it
      void processDocumentFile(file);
    } else {
      handleStageFile(file);
    }
  };

  const handleOpenSample = useCallback(() => {
    setErrorMessage(null);
    setStagedFile(null);
    setActiveDoc({ ...SAMPLE_DOCUMENT, blocks: SAMPLE_DOCUMENT.blocks.map((b) => ({ ...b })) });
    setCurrentPageIndex(0);
    setViewMode('reader');
    setIsReaderFullscreen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleReturnHome = useCallback(() => {
    setActiveDoc(null);
    setViewMode('reader');
    setIsReaderFullscreen(false);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleChangeView = useCallback((nextView: ViewMode) => {
    if (nextView !== 'reader') {
      setIsReaderFullscreen(false);
    }
    setViewMode(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Keep book preview and exported PDF guaranteed in Dark Mode whenever app theme is dark
  const effectiveSettings = useMemo<BookSettings>(() => {
    if (themeMode === 'dark') {
      return { ...settings, paperTheme: 'night' };
    }
    return settings.paperTheme === 'night'
      ? { ...settings, paperTheme: 'paper' }
      : settings;
  }, [settings, themeMode]);

  const handleDownloadFormat = useCallback(
    (formatId: DeviceFormatId) => {
      if (!activeDoc) return;
      void (async () => {
        try {
          const result = await exportResponsivePdf(activeDoc, effectiveSettings, formatId);
          const label = DEVICE_FORMATS[formatId].label;
          const modeLabel = themeMode === 'dark' ? ' · Dark' : '';
          showToast(`Downloaded ${result.fileName} (${label}${modeLabel} · ${result.pageCount} pages).`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'PDF generation failed.';
          showToast(msg);
        }
      })();
    },
    [activeDoc, effectiveSettings, themeMode, showToast]
  );

  const handleDownloadAll = useCallback(() => {
    if (!activeDoc) return;
    DEVICE_FORMAT_LIST.forEach((fmt, idx) => {
      window.setTimeout(() => {
        void exportResponsivePdf(activeDoc, effectiveSettings, fmt.id).catch(() => {
          // Continue exporting remaining formats
        });
      }, idx * 280);
    });
    const modeLabel = themeMode === 'dark' ? ' (Dark Mode)' : '';
    showToast(`Downloading Phone, Tablet, Laptop, and Mac PDF editions${modeLabel}.`);
  }, [activeDoc, effectiveSettings, themeMode, showToast]);

  // Reflow active document into exact book pages for the chosen device size & typography
  const pagination = useMemo(() => {
    if (!activeDoc) return null;
    return paginateDocument(activeDoc, effectiveSettings);
  }, [activeDoc, effectiveSettings]);

  const activeFormatSpec = DEVICE_FORMATS[effectiveSettings.formatId];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F1EA] dark:bg-[#141210] text-[#1B1815] dark:text-[#EDE7DC] transition-colors">
      {/* Hidden native document picker (PDF, scanned PDF, Word, text) */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_DOCUMENT_TYPES}
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Choose a PDF, scanned PDF, or Word document to convert"
      />

      <Header
        hasDocument={Boolean(activeDoc)}
        viewMode={viewMode}
        onChangeView={handleChangeView}
        onTriggerUpload={triggerUpload}
        onReturnHome={handleReturnHome}
        onQuickDownload={() => handleDownloadFormat(settings.formatId)}
        activeFormatLabel={activeFormatSpec.label}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
      />

      {/* Mobile workspace tabs (static, scrolls naturally below sticky header) */}
      {activeDoc && (
        <div className="md:hidden border-b border-[#D8D1C4] dark:border-[#2C2722] bg-[#FAF8F3] dark:bg-[#191613] transition-colors">
          <nav
            aria-label="Mobile workspace navigation"
            className="mx-auto flex max-w-[1320px] items-center gap-1 px-4 py-2 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => handleChangeView('reader')}
              className={`cursor-pointer rounded-[2px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors border-b ${
                viewMode === 'reader'
                  ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                  : 'border-transparent text-[#625B52] dark:text-[#A49B8F]'
              }`}
            >
              Book Reader
            </button>
            <button
              type="button"
              onClick={() => handleChangeView('editor')}
              className={`cursor-pointer rounded-[2px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors border-b ${
                viewMode === 'editor'
                  ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                  : 'border-transparent text-[#625B52] dark:text-[#A49B8F]'
              }`}
            >
              Text Editor
            </button>
            <button
              type="button"
              onClick={() => handleChangeView('formats')}
              className={`cursor-pointer rounded-[2px] px-3 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors border-b ${
                viewMode === 'formats'
                  ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                  : 'border-transparent text-[#625B52] dark:text-[#A49B8F]'
              }`}
            >
              Change Size
            </button>
            <button
              type="button"
              onClick={triggerUpload}
              className="cursor-pointer rounded-[2px] px-3 py-1.5 text-[13px] font-medium text-[#625B52] dark:text-[#A49B8F] whitespace-nowrap shrink-0"
            >
              Add New
            </button>
            <button
              type="button"
              onClick={handleReturnHome}
              className="cursor-pointer rounded-[2px] px-3 py-1.5 text-[13px] font-medium text-[#625B52] dark:text-[#A49B8F] whitespace-nowrap shrink-0"
            >
              Try Another
            </button>
          </nav>
        </div>
      )}

      {/* Active Screen — previous page is unmounted/hidden on navigation */}
      <div className="flex-1">
        {!activeDoc || !pagination ? (
          <UploadView
            detectedFormat={detectedFormat}
            selectedFormat={settings.formatId}
            isManualOverride={isManualOverride}
            onSelectFormat={handleSelectFormat}
            stagedFile={stagedFile}
            onStageFile={handleStageFile}
            onClearStagedFile={handleClearStagedFile}
            onConvert={handleConvertStaged}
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
            settings={effectiveSettings}
            onUpdateSettings={updateSettings}
            onDownloadFormat={handleDownloadFormat}
            onChangeView={handleChangeView}
            currentPageIndex={currentPageIndex}
            onChangePageIndex={setCurrentPageIndex}
            isFullscreen={isReaderFullscreen}
            onToggleFullscreen={setIsReaderFullscreen}
            isManualOverride={isManualOverride}
            detectedFormat={detectedFormat}
            onResetToDetectedDevice={handleResetToDetectedDevice}
            themeMode={themeMode}
            onToggleTheme={handleToggleTheme}
            onTriggerUpload={triggerUpload}
            onReturnHome={handleReturnHome}
          />
        ) : viewMode === 'editor' ? (
          <TextEditor
            doc={activeDoc}
            onUpdateDocument={setActiveDoc}
            onChangeView={handleChangeView}
            onNotify={showToast}
          />
        ) : (
          <ExportPanel
            doc={activeDoc}
            settings={effectiveSettings}
            onUpdateSettings={updateSettings}
            onDownloadFormat={handleDownloadFormat}
            onDownloadAll={handleDownloadAll}
            onChangeView={handleChangeView}
            onNotify={showToast}
          />
        )}
      </div>

      {/* Quiet editorial colophon footer */}
      <footer className="border-t border-[#D8D1C4] dark:border-[#2C2722] bg-[#F4F1EA] dark:bg-[#141210] py-7 transition-colors">
        <div className="mx-auto flex max-w-[1320px] flex-col sm:flex-row items-center justify-between gap-2 px-5 sm:px-8 text-[12.5px] text-[#625B52] dark:text-[#A49B8F]">
          <span className="font-serif text-[16px] font-semibold text-[#1B1815] dark:text-[#EDE7DC]">
            Folio<span className="text-[#8B2E1B] dark:text-[#D47254]">.</span>
          </span>
          <span className="font-serif italic text-[13px]">
            Set for Phone, Tablet, Laptop, and Mac
          </span>
        </div>
      </footer>

      {/* Transient download / action confirmation toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-4 py-2.5 text-[13px] font-medium text-[#F4F1EA] dark:text-[#141210] shadow-lg anim-soft-fade whitespace-nowrap max-w-[92vw] truncate"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
