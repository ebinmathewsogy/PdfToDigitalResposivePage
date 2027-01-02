import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent,
} from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Laptop,
  List,
  Maximize2,
  Monitor,
  Moon,
  RotateCcw,
  Smartphone,
  SlidersHorizontal,
  Sun,
  Tablet,
  Upload,
  X,
} from 'lucide-react';
import { PageSheet } from '@/src/components/PageSheet';
import {
  DEVICE_FORMATS,
  DEVICE_FORMAT_LIST,
  FONT_SCALE_FACTORS,
  MARGIN_SCALE_FACTORS,
  PAPER_PALETTES,
} from '@/src/lib/deviceFormats';
import { paginateDocument, type PaginationResult } from '@/src/lib/textPaginator';
import type {
  AppThemeMode,
  BookFontFamily,
  BookSettings,
  DeviceFormatId,
  FontScaleId,
  MarginScaleId,
  PaperTheme,
  ParsedDocument,
  ReflowedPage,
  ViewMode,
} from '@/src/types/document';

interface BookReaderProps {
  doc: ParsedDocument;
  pagination: PaginationResult;
  settings: BookSettings;
  onUpdateSettings: (patch: Partial<BookSettings>) => void;
  onDownloadFormat: (formatId: DeviceFormatId) => void;
  onChangeView: (view: ViewMode) => void;
  currentPageIndex: number;
  onChangePageIndex: (idx: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: (next: boolean) => void;
  isManualOverride: boolean;
  detectedFormat: DeviceFormatId;
  onResetToDetectedDevice: () => void;
  themeMode: AppThemeMode;
  onToggleTheme: () => void;
  onTriggerUpload: () => void;
  onReturnHome: () => void;
}

interface FlipState {
  direction: 'forward' | 'backward';
  fromIndex: number;
  toIndex: number;
  isSpread: boolean;
}

function FormatIcon({ id, className }: { id: DeviceFormatId; className?: string }) {
  if (id === 'phone') return <Smartphone className={className} aria-hidden="true" />;
  if (id === 'tablet') return <Tablet className={className} aria-hidden="true" />;
  if (id === 'laptop') return <Laptop className={className} aria-hidden="true" />;
  return <Monitor className={className} aria-hidden="true" />;
}

export function BookReader({
  doc,
  pagination,
  settings,
  onUpdateSettings,
  onDownloadFormat,
  onChangeView,
  currentPageIndex,
  onChangePageIndex,
  isFullscreen,
  onToggleFullscreen,
  isManualOverride,
  detectedFormat,
  onResetToDetectedDevice,
  themeMode,
  onToggleTheme,
  onTriggerUpload,
  onReturnHome,
}: BookReaderProps) {
  const spec = DEVICE_FORMATS[settings.formatId];
  const palette = PAPER_PALETTES[settings.paperTheme];

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1100,
    height: typeof window !== 'undefined' ? Math.max(320, window.innerHeight - 130) : 640,
  });
  const [flipState, setFlipState] = useState<FlipState | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [showTypography, setShowTypography] = useState(false);
  const [showChapters, setShowChapters] = useState(false);
  const [showSizePicker, setShowSizePicker] = useState(false);

  const typoMenuRef = useRef<HTMLDivElement>(null);
  const chaptersMenuRef = useRef<HTMLDivElement>(null);
  const sizeMenuRef = useRef<HTMLDivElement>(null);

  // Track exact available stage width & height for fullscreen exact-device fill and responsive scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth || window.innerWidth || 1000;
      const h = el.clientHeight || Math.max(300, window.innerHeight - 130);
      setStageSize((prev) =>
        Math.abs(prev.width - w) < 2 && Math.abs(prev.height - h) < 2
          ? prev
          : { width: w, height: h }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isFullscreen]);

  const containerWidth = stageSize.width;

  // Lock background scroll while in fullscreen book preview
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  // Close popovers on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showTypography && typoMenuRef.current && !typoMenuRef.current.contains(target)) {
        setShowTypography(false);
      }
      if (showChapters && chaptersMenuRef.current && !chaptersMenuRef.current.contains(target)) {
        setShowChapters(false);
      }
      if (showSizePicker && sizeMenuRef.current && !sizeMenuRef.current.contains(target)) {
        setShowSizePicker(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showTypography, showChapters, showSizePicker]);

  // Clean up any running flip timer on unmount
  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  // When fullscreen preview is showing the user's exact detected device (not manually overridden),
  // re-paginate directly to the exact screen stage dimensions so the book fills 100% edge-to-edge.
  const isExactDeviceFill = isFullscreen && !isManualOverride && stageSize.width >= 240 && stageSize.height >= 260;

  const activePagination = useMemo(() => {
    if (!isExactDeviceFill) return pagination;
    return paginateDocument(doc, settings, {
      widthPx: stageSize.width,
      heightPx: stageSize.height,
    });
  }, [isExactDeviceFill, pagination, doc, settings, stageSize.width, stageSize.height]);

  const { pages, chapters, paddingPx, pageWidthPx, pageHeightPx } = activePagination;

  // Spread mode only activates in non-exact-fill mode when user chooses it AND viewport is wide enough
  const isSpreadActive = !isExactDeviceFill && settings.spreadMode && containerWidth >= 680;
  const pageStep = isSpreadActive ? 2 : 1;

  // Snap current index to even boundary in spread mode
  const normalizedIndex = useMemo(() => {
    const maxIdx = Math.max(0, pages.length - 1);
    const clamped = Math.min(Math.max(0, currentPageIndex), maxIdx);
    return isSpreadActive ? clamped - (clamped % 2) : clamped;
  }, [currentPageIndex, isSpreadActive, pages.length]);

  useEffect(() => {
    if (normalizedIndex !== currentPageIndex) {
      onChangePageIndex(normalizedIndex);
    }
  }, [normalizedIndex, currentPageIndex, onChangePageIndex]);

  const naturalBookWidth = isSpreadActive ? pageWidthPx * 2 : pageWidthPx;
  const naturalBookHeight = pageHeightPx;

  // Scale book smoothly (1:1 exact fill when matching device fullscreen, or enlarged proportion preview otherwise)
  const scale = useMemo(() => {
    if (isExactDeviceFill) return 1;
    const maxW = containerWidth < 640 ? Math.max(240, containerWidth - 20) : Math.max(240, containerWidth - 112);
    const maxH = isFullscreen
      ? Math.max(260, stageSize.height - 24)
      : Math.max(360, Math.min(680, (typeof window !== 'undefined' ? window.innerHeight : 800) - 280));
    const wScale = maxW / naturalBookWidth;
    const hScale = maxH / naturalBookHeight;
    const maxScale = isFullscreen ? 2.2 : 1;
    return Math.min(maxScale, Math.max(0.32, Math.min(wScale, hScale)));
  }, [isExactDeviceFill, containerWidth, stageSize.height, naturalBookWidth, naturalBookHeight, isFullscreen]);

  const canGoPrev = normalizedIndex > 0;
  const canGoNext = isSpreadActive
    ? normalizedIndex + 2 < pages.length
    : normalizedIndex + 1 < pages.length;

  const triggerTurn = useCallback(
    (direction: 'forward' | 'backward') => {
      if (flipState) return;
      const targetIdx =
        direction === 'forward'
          ? Math.min(pages.length - 1, normalizedIndex + pageStep)
          : Math.max(0, normalizedIndex - pageStep);

      const alignedTarget = isSpreadActive ? targetIdx - (targetIdx % 2) : targetIdx;
      if (alignedTarget === normalizedIndex) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        onChangePageIndex(alignedTarget);
        return;
      }

      const durationMs = isSpreadActive ? 2000 : 1800;
      setFlipState({
        direction,
        fromIndex: normalizedIndex,
        toIndex: alignedTarget,
        isSpread: isSpreadActive,
      });

      flipTimerRef.current = window.setTimeout(() => {
        onChangePageIndex(alignedTarget);
        setFlipState(null);
        flipTimerRef.current = null;
      }, durationMs);
    },
    [flipState, pages.length, normalizedIndex, pageStep, isSpreadActive, onChangePageIndex]
  );

  const jumpToPage = useCallback(
    (oneBasedPageNumber: number) => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = null;
      }
      setFlipState(null);
      const rawIdx = Math.min(Math.max(0, oneBasedPageNumber - 1), Math.max(0, pages.length - 1));
      const aligned = isSpreadActive ? rawIdx - (rawIdx % 2) : rawIdx;
      onChangePageIndex(aligned);
      setShowChapters(false);
    },
    [isSpreadActive, onChangePageIndex, pages.length]
  );

  // Keyboard navigation (ArrowLeft / ArrowRight / PageUp / PageDown / Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'Escape') {
        if (showSizePicker || showTypography || showChapters) {
          setShowSizePicker(false);
          setShowTypography(false);
          setShowChapters(false);
        } else if (isFullscreen) {
          onToggleFullscreen(false);
        }
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (canGoNext) {
          e.preventDefault();
          triggerTurn('forward');
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (canGoPrev) {
          e.preventDefault();
          triggerTurn('backward');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canGoNext, canGoPrev, triggerTurn, isFullscreen, onToggleFullscreen, showSizePicker, showTypography, showChapters]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < 42) return;
    if (deltaX < 0 && canGoNext) triggerTurn('forward');
    if (deltaX > 0 && canGoPrev) triggerTurn('backward');
  };

  const getPage = (idx: number): ReflowedPage | null => {
    if (idx < 0 || idx >= pages.length) return null;
    return pages[idx];
  };

  // Compute physical paper stack thicknesses on left/right edges based on reading progress
  const progressRatio = pages.length > 1 ? normalizedIndex / (pages.length - 1) : 0;
  const leftEdgeLayers = isSpreadActive ? Math.round(progressRatio * 4) + (normalizedIndex > 0 ? 1 : 0) : 0;
  const rightEdgeLayers = Math.round((1 - progressRatio) * 4) + (canGoNext ? 1 : 0);

  // Page range label
  const pageRangeLabel = useMemo(() => {
    if (pages.length === 0) return '0 / 0';
    if (!isSpreadActive) {
      return `Page ${normalizedIndex + 1} of ${pages.length}`;
    }
    const leftNum = normalizedIndex + 1;
    const rightNum = normalizedIndex + 2 <= pages.length ? normalizedIndex + 2 : null;
    return rightNum
      ? `Pages ${leftNum}–${rightNum} of ${pages.length}`
      : `Page ${leftNum} of ${pages.length}`;
  }, [isSpreadActive, normalizedIndex, pages.length]);

  const activeFormatSpec = DEVICE_FORMATS[settings.formatId];

  // Determine exact pages shown on static base & flipping sheet
  let leftBasePage: ReflowedPage | null = null;
  let rightBasePage: ReflowedPage | null = null;
  let singleBasePage: ReflowedPage | null = null;
  let singleFlipPage: ReflowedPage | null = null;

  if (isSpreadActive) {
    if (flipState && flipState.isSpread) {
      if (flipState.direction === 'forward') {
        leftBasePage = getPage(flipState.fromIndex);
        rightBasePage = getPage(flipState.toIndex + 1);
      } else {
        leftBasePage = getPage(flipState.toIndex);
        rightBasePage = getPage(flipState.fromIndex + 1);
      }
    } else {
      leftBasePage = getPage(normalizedIndex);
      rightBasePage = getPage(normalizedIndex + 1);
    }
  } else {
    if (flipState && !flipState.isSpread) {
      if (flipState.direction === 'forward') {
        singleBasePage = getPage(flipState.toIndex);
        singleFlipPage = getPage(flipState.fromIndex);
      } else {
        singleBasePage = getPage(flipState.fromIndex);
        singleFlipPage = getPage(flipState.toIndex);
      }
    } else {
      singleBasePage = getPage(normalizedIndex);
    }
  }

  const figureTotal = (doc.imageCount ?? 0) + (doc.equationCount ?? 0);

  return (
    <main
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#F4F1EA] dark:bg-[#141210] anim-page-enter overflow-hidden'
          : 'mx-auto max-w-[1320px] px-4 sm:px-8 pt-4 pb-10 anim-page-enter'
      }
    >
      {/* Fullscreen Top Control Bar: Exit · Change Size · Download as PDF */}
      {isFullscreen ? (
        <div className="flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 py-2.5 border-b border-[#D8D1C4] dark:border-[#2C2722] bg-[#F4F1EA] dark:bg-[#141210] shrink-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setShowSizePicker(false);
                onToggleFullscreen(false);
              }}
              aria-label="Exit fullscreen preview"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
            >
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Exit</span>
            </button>

            <div className="hidden xl:block min-w-0">
              <p className="truncate font-serif text-[16px] font-semibold leading-tight text-[#1B1815] dark:text-[#EDE7DC]">
                {doc.title}
              </p>
              <p className="truncate font-mono text-[11px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                {activeFormatSpec.label} · {activeFormatSpec.widthMm} × {activeFormatSpec.heightMm} mm · {pageRangeLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Add New (upload a new document straight into preview) */}
            <button
              type="button"
              onClick={() => {
                setShowSizePicker(false);
                onTriggerUpload();
              }}
              aria-label="Add New file"
              title="Add New"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-2.5 sm:px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Add New</span>
            </button>

            {/* Try Another (return to upload screen to choose another file) */}
            <button
              type="button"
              onClick={() => {
                setShowSizePicker(false);
                onReturnHome();
              }}
              aria-label="Try Another file"
              title="Try Another"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-2.5 sm:px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Try Another</span>
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="cursor-pointer inline-flex h-[34px] w-[34px] items-center justify-center rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="h-4 w-4 text-[#D47254]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[#8B2E1B]" aria-hidden="true" />
              )}
            </button>

            {/* Change Size dropdown */}
            <div className="relative" ref={sizeMenuRef}>
              <button
                type="button"
                onClick={() => setShowSizePicker((v) => !v)}
                aria-expanded={showSizePicker}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0"
              >
                <FormatIcon id={settings.formatId} className="h-3.5 w-3.5 shrink-0 text-[#625B52] dark:text-[#A49B8F]" />
                <span>Change Size</span>
              </button>

              {showSizePicker && (
                <div className="absolute right-0 mt-2 w-60 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] p-1.5 shadow-xl z-50 anim-soft-fade">
                  <button
                    type="button"
                    onClick={() => {
                      setFlipState(null);
                      onResetToDetectedDevice();
                      setShowSizePicker(false);
                    }}
                    className={`cursor-pointer w-full flex items-center justify-between gap-2 rounded-[2px] px-3 py-2 text-left text-[13px] mb-1 border-b border-[#D8D1C4] dark:border-[#2C2722] transition-colors ${
                      !isManualOverride
                        ? 'text-[#8B2E1B] dark:text-[#D47254] font-semibold bg-[#EFEAE0] dark:bg-[#24201B]'
                        : 'text-[#1B1815] dark:text-[#EDE7DC] hover:bg-[#EFEAE0] dark:hover:bg-[#24201B]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FormatIcon id={detectedFormat} className="h-3.5 w-3.5 shrink-0" />
                      <span>Exact Screen</span>
                    </span>
                    <span className="font-mono text-[11px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                      {DEVICE_FORMATS[detectedFormat].label}
                    </span>
                  </button>
                  {DEVICE_FORMAT_LIST.map((fmt) => {
                    const active = isManualOverride && fmt.id === settings.formatId;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => {
                          setFlipState(null);
                          onUpdateSettings({
                            formatId: fmt.id,
                            spreadMode: fmt.id === 'phone' ? false : settings.spreadMode,
                          });
                          setShowSizePicker(false);
                        }}
                        className={`cursor-pointer w-full flex items-center justify-between gap-2 rounded-[2px] px-3 py-2 text-left text-[13px] transition-colors ${
                          active
                            ? 'text-[#8B2E1B] dark:text-[#D47254] font-semibold bg-[#EFEAE0] dark:bg-[#24201B]'
                            : 'text-[#1B1815] dark:text-[#EDE7DC] hover:bg-[#EFEAE0] dark:hover:bg-[#24201B]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <FormatIcon id={fmt.id} className="h-3.5 w-3.5 shrink-0" />
                          <span>{fmt.label}</span>
                        </span>
                        <span className="font-mono text-[11px] text-[#625B52] dark:text-[#A49B8F] tabular-nums">
                          {fmt.widthMm}×{fmt.heightMm}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Download as PDF primary action */}
            <button
              type="button"
              onClick={() => onDownloadFormat(settings.formatId)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] bg-[#1B1815] dark:bg-[#EDE7DC] px-3.5 sm:px-4 py-1.5 text-[13px] font-semibold text-[#FAF8F3] dark:text-[#141210] transition-colors hover:bg-[#8B2E1B] dark:hover:bg-[#D47254] dark:hover:text-[#141210] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B]"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Download as PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>
          </div>
        </div>
      ) : (
        /* Compact Workspace Controls Bar */
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D8D1C4] dark:border-[#2C2722]">
        {/* Left: Document title + quiet metadata */}
        <div className="min-w-0 max-w-full sm:max-w-[320px]">
          <h1 className="truncate font-serif text-[19px] font-semibold tracking-[-0.015em] text-[#1B1815] dark:text-[#EDE7DC]">
            {doc.title}
          </h1>
          <p className="truncate text-[12px] text-[#625B52] dark:text-[#A49B8F] font-mono tabular-nums">
            {activeFormatSpec.label} · {activeFormatSpec.widthMm} × {activeFormatSpec.heightMm} mm · {pages.length} pp
            {figureTotal > 0 ? ` · ${doc.imageCount ?? 0} img · ${doc.equationCount ?? 0} eq` : ''}
          </p>
        </div>

        {/* Center: Device Format bottom-rule tabs */}
        <div
          role="tablist"
          aria-label="Select book device size"
          className="inline-flex items-center gap-4 border-b border-transparent"
        >
          {DEVICE_FORMAT_LIST.map((fmt) => {
            const active = fmt.id === settings.formatId;
            return (
              <button
                key={fmt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFlipState(null);
                  onUpdateSettings({
                    formatId: fmt.id,
                    spreadMode: fmt.id === 'phone' ? false : settings.spreadMode,
                  });
                }}
                className={`cursor-pointer inline-flex items-center gap-1.5 pb-1.5 -mb-px border-b-2 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#8B2E1B] dark:border-[#D47254] text-[#1B1815] dark:text-[#EDE7DC]'
                    : 'border-transparent text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
                }`}
              >
                <FormatIcon id={fmt.id} className="h-3.5 w-3.5 shrink-0" />
                <span>{fmt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Spread toggle, Paper tone, Typography & Chapters */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Spread / Single toggle (desktop/tablet) */}
          <div className="hidden md:inline-flex items-center rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] p-0.5">
            <button
              type="button"
              onClick={() => {
                setFlipState(null);
                onUpdateSettings({ spreadMode: false });
              }}
              aria-pressed={!settings.spreadMode}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                !settings.spreadMode
                  ? 'bg-[#1B1815] dark:bg-[#EDE7DC] text-[#FAF8F3] dark:text-[#141210]'
                  : 'text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Single</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFlipState(null);
                onUpdateSettings({ spreadMode: true });
              }}
              aria-pressed={settings.spreadMode}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                settings.spreadMode
                  ? 'bg-[#1B1815] dark:bg-[#EDE7DC] text-[#FAF8F3] dark:text-[#141210]'
                  : 'text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Spread</span>
            </button>
          </div>

          {/* Paper tone circles */}
          <div
            className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-2.5 py-1.5"
            aria-label="Paper tone"
          >
            {(['white', 'paper', 'night'] as PaperTheme[]).map((tone) => {
              const p = PAPER_PALETTES[tone];
              const active = settings.paperTheme === tone;
              return (
                <button
                  key={tone}
                  type="button"
                  onClick={() => onUpdateSettings({ paperTheme: tone })}
                  title={p.label}
                  aria-label={`${p.label} paper`}
                  aria-pressed={active}
                  className={`cursor-pointer h-[18px] w-[18px] rounded-full transition-transform ${
                    active
                      ? 'ring-2 ring-[#8B2E1B] dark:ring-[#D47254] ring-offset-1 ring-offset-[#FAF8F3] dark:ring-offset-[#1B1815] scale-105'
                      : 'border border-[#B9B0A1] dark:border-[#4B433B] hover:scale-105'
                  }`}
                  style={{ backgroundColor: p.pageBg }}
                />
              );
            })}
          </div>

          {/* Chapters menu */}
          {chapters.length > 0 && (
            <div className="relative" ref={chaptersMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setShowChapters((v) => !v);
                  setShowTypography(false);
                }}
                aria-expanded={showChapters}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[12.5px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0"
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Contents</span>
              </button>

              {showChapters && (
                <div className="absolute right-0 mt-2 w-72 max-h-80 overflow-y-auto folio-scroll rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] p-2 shadow-xl z-30 anim-soft-fade">
                  <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[#D8D1C4] dark:border-[#2C2722] mb-1">
                    <span className="font-serif text-[13.5px] font-semibold text-[#1B1815] dark:text-[#EDE7DC]">Chapters</span>
                    <button
                      type="button"
                      onClick={() => setShowChapters(false)}
                      aria-label="Close contents"
                      className="cursor-pointer text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {chapters.map((ch) => {
                    const isCurrent =
                      ch.pageNumber === normalizedIndex + 1 ||
                      (isSpreadActive && ch.pageNumber === normalizedIndex + 2);
                    return (
                      <button
                        key={`${ch.title}-${ch.pageNumber}`}
                        type="button"
                        onClick={() => jumpToPage(ch.pageNumber)}
                        className={`cursor-pointer w-full flex items-baseline justify-between gap-3 rounded-[2px] px-2.5 py-2 text-left text-[13px] transition-colors ${
                          isCurrent
                            ? 'bg-[#EFEAE0] dark:bg-[#24201B] text-[#8B2E1B] dark:text-[#D47254] font-medium'
                            : 'text-[#1B1815] dark:text-[#EDE7DC] hover:bg-[#EFEAE0] dark:hover:bg-[#24201B]'
                        }`}
                      >
                        <span className="truncate">{ch.title}</span>
                        <span className="font-mono text-[11.5px] text-[#625B52] dark:text-[#A49B8F] tabular-nums shrink-0">
                          {ch.pageNumber}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Typography & layout popover */}
          <div className="relative" ref={typoMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowTypography((v) => !v);
                setShowChapters(false);
              }}
              aria-expanded={showTypography}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[12.5px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Text</span>
            </button>

            {showTypography && (
              <div className="absolute right-0 mt-2 w-72 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] p-4 shadow-xl z-30 anim-soft-fade space-y-4">
                <div className="flex items-center justify-between border-b border-[#D8D1C4] dark:border-[#2C2722] pb-2">
                  <span className="font-serif text-[14.5px] font-semibold text-[#1B1815] dark:text-[#EDE7DC]">Page Typography</span>
                  <button
                    type="button"
                    onClick={() => setShowTypography(false)}
                    aria-label="Close typography settings"
                    className="cursor-pointer text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Typeface */}
                <div>
                  <p className="text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-1.5">Typeface</p>
                  <div className="grid grid-cols-2 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#141210] p-0.5">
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

                {/* Text Size */}
                <div>
                  <p className="text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-1.5">Text size</p>
                  <div className="grid grid-cols-4 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#141210] p-0.5">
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

                {/* Margins */}
                <div>
                  <p className="text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#625B52] dark:text-[#A49B8F] mb-1.5">Margins</p>
                  <div className="grid grid-cols-3 gap-1 rounded-[3px] border border-[#D8D1C4] dark:border-[#2C2722] bg-[#EFEAE0] dark:bg-[#141210] p-0.5">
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

                {/* Checkboxes */}
                <div className="space-y-2.5 pt-2 border-t border-[#D8D1C4] dark:border-[#2C2722] text-[13px] text-[#1B1815] dark:text-[#EDE7DC]">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Justify paragraphs</span>
                    <input
                      type="checkbox"
                      checked={settings.justifyText}
                      onChange={(e) => onUpdateSettings({ justifyText: e.target.checked })}
                      className="h-4 w-4 accent-[#8B2E1B] dark:accent-[#D47254] rounded-[2px]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Cover page</span>
                    <input
                      type="checkbox"
                      checked={settings.includeCoverPage}
                      onChange={(e) => onUpdateSettings({ includeCoverPage: e.target.checked })}
                      className="h-4 w-4 accent-[#8B2E1B] dark:accent-[#D47254] rounded-[2px]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Running header</span>
                    <input
                      type="checkbox"
                      checked={settings.showRunningHeader}
                      onChange={(e) => onUpdateSettings({ showRunningHeader: e.target.checked })}
                      className="h-4 w-4 accent-[#8B2E1B] dark:accent-[#D47254] rounded-[2px]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Page numbers</span>
                    <input
                      type="checkbox"
                      checked={settings.showPageNumbers}
                      onChange={(e) => onUpdateSettings({ showPageNumbers: e.target.checked })}
                      className="h-4 w-4 accent-[#8B2E1B] dark:accent-[#D47254] rounded-[2px]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Fullscreen Preview button */}
          <button
            type="button"
            onClick={() => onToggleFullscreen(true)}
            aria-label="Enter fullscreen preview"
            title="Fullscreen preview"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[12.5px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Fullscreen</span>
          </button>
        </div>
      </div>
      )}

      {/* Book Reading Stage */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative flex items-center justify-center select-none ${
          isExactDeviceFill
            ? 'flex-1 min-h-0 w-full p-0 overflow-hidden'
            : isFullscreen
              ? 'flex-1 min-h-0 w-full py-3 px-2 sm:px-6 overflow-hidden'
              : 'py-8 sm:py-10 min-h-[420px]'
        }`}
      >
        {/* Previous Page Button (left side on desktop) */}
        <button
          type="button"
          onClick={() => triggerTurn('backward')}
          disabled={!canGoPrev || Boolean(flipState)}
          aria-label="Previous page"
          className={`hidden sm:flex cursor-pointer absolute ${
            isExactDeviceFill ? 'left-3' : 'left-0 lg:left-2'
          } z-20 h-11 w-11 items-center justify-center rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3]/95 dark:bg-[#1B1815]/95 text-[#1B1815] dark:text-[#EDE7DC] shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B] ${
            canGoPrev
              ? 'opacity-85 hover:opacity-100 hover:border-[#8B2E1B] dark:hover:border-[#D47254] hover:text-[#8B2E1B] dark:hover:text-[#D47254]'
              : 'opacity-25 cursor-not-allowed'
          }`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Scaled Book Container */}
        <div
          className="relative book-stage"
          style={{
            width: `${Math.round(naturalBookWidth * scale)}px`,
            height: `${Math.round(naturalBookHeight * scale)}px`,
          }}
        >
          <div
            className="relative book-3d"
            style={{
              width: `${naturalBookWidth}px`,
              height: `${naturalBookHeight}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            {/* Physical Stacked Page Edges (Left side in Spread Mode) */}
            {isSpreadActive &&
              Array.from({ length: leftEdgeLayers }).map((_, i) => {
                const offset = (i + 1) * 2.5;
                return (
                  <div
                    key={`le-${i}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[2px] bottom-[2px] rounded-l-[2px]"
                    style={{
                      left: `-${offset}px`,
                      width: `${naturalBookWidth / 2}px`,
                      backgroundColor: palette.pageEdge,
                      borderLeft: `1px solid ${palette.pageRule}`,
                      borderTop: `1px solid ${palette.pageRule}`,
                      borderBottom: `1px solid ${palette.pageRule}`,
                      zIndex: -1 - i,
                    }}
                  />
                );
              })}

            {/* Physical Stacked Page Edges (Right side — hidden during edge-to-edge exact device fill) */}
            {!isExactDeviceFill &&
              Array.from({ length: rightEdgeLayers }).map((_, i) => {
                const offset = (i + 1) * 2.5;
                return (
                  <div
                    key={`re-${i}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[2px] bottom-[2px] rounded-r-[2px]"
                    style={{
                      right: `-${offset}px`,
                      width: `${isSpreadActive ? naturalBookWidth / 2 : naturalBookWidth}px`,
                      backgroundColor: palette.pageEdge,
                      borderRight: `1px solid ${palette.pageRule}`,
                      borderTop: `1px solid ${palette.pageRule}`,
                      borderBottom: `1px solid ${palette.pageRule}`,
                      zIndex: -1 - i,
                    }}
                  />
                );
              })}

            {/* Main Open Book or Single Page Volume */}
            <div
              className={`relative flex ${
                isExactDeviceFill
                  ? 'rounded-none'
                  : palette.isDark
                    ? 'rounded-[3px] book-elevation-dark'
                    : 'rounded-[3px] book-elevation'
              }`}
              style={{
                width: `${naturalBookWidth}px`,
                height: `${naturalBookHeight}px`,
                backgroundColor: palette.pageBg,
              }}
            >
              {isSpreadActive ? (
                <>
                  {/* Left Static Page */}
                  <div className="relative overflow-hidden rounded-l-[3px]">
                    <PageSheet
                      page={leftBasePage}
                      totalPages={pages.length}
                      settings={settings}
                      paddingPx={paddingPx}
                      widthPx={pageWidthPx}
                      heightPx={pageHeightPx}
                      side="left"
                    />
                    {flipState?.direction === 'backward' && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black anim-underlying-reveal"
                      />
                    )}
                  </div>

                  {/* Center Binding Hairline */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px z-10"
                    style={{
                      backgroundColor: palette.isDark
                        ? 'rgba(0,0,0,0.65)'
                        : 'rgba(28,26,24,0.12)',
                    }}
                  />

                  {/* Right Static Page */}
                  <div className="relative overflow-hidden rounded-r-[3px]">
                    <PageSheet
                      page={rightBasePage}
                      totalPages={pages.length}
                      settings={settings}
                      paddingPx={paddingPx}
                      widthPx={pageWidthPx}
                      heightPx={pageHeightPx}
                      side="right"
                    />
                    {flipState?.direction === 'forward' && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-black anim-underlying-reveal"
                      />
                    )}
                  </div>

                  {/* Animated 3D Turning Leaf (Spread Forward) */}
                  {flipState && flipState.isSpread && flipState.direction === 'forward' && (
                    <div
                      className="flip-leaf anim-flip-forward-spread pointer-events-none absolute top-0 z-20"
                      style={{
                        left: `${pageWidthPx}px`,
                        width: `${pageWidthPx}px`,
                        height: `${pageHeightPx}px`,
                      }}
                    >
                      {/* Front face: outgoing right page */}
                      <div className="flip-face absolute inset-0 overflow-hidden rounded-r-[3px]">
                        <PageSheet
                          page={getPage(flipState.fromIndex + 1)}
                          totalPages={pages.length}
                          settings={settings}
                          paddingPx={paddingPx}
                          widthPx={pageWidthPx}
                          heightPx={pageHeightPx}
                          side="right"
                        />
                        <div className="absolute inset-0 bg-gradient-to-l from-black/25 via-black/10 to-transparent anim-flip-shadow" />
                      </div>
                      {/* Back face: incoming left page */}
                      <div className="flip-face flip-face-back absolute inset-0 overflow-hidden rounded-l-[3px]">
                        <PageSheet
                          page={getPage(flipState.toIndex)}
                          totalPages={pages.length}
                          settings={settings}
                          paddingPx={paddingPx}
                          widthPx={pageWidthPx}
                          heightPx={pageHeightPx}
                          side="left"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/20 via-black/8 to-transparent anim-flip-shadow" />
                      </div>
                    </div>
                  )}

                  {/* Animated 3D Turning Leaf (Spread Backward) */}
                  {flipState && flipState.isSpread && flipState.direction === 'backward' && (
                    <div
                      className="flip-leaf anim-flip-backward-spread pointer-events-none absolute top-0 z-20"
                      style={{
                        left: '0px',
                        width: `${pageWidthPx}px`,
                        height: `${pageHeightPx}px`,
                      }}
                    >
                      {/* Front face: outgoing left page */}
                      <div className="flip-face absolute inset-0 overflow-hidden rounded-l-[3px]">
                        <PageSheet
                          page={getPage(flipState.fromIndex)}
                          totalPages={pages.length}
                          settings={settings}
                          paddingPx={paddingPx}
                          widthPx={pageWidthPx}
                          heightPx={pageHeightPx}
                          side="left"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-black/25 via-black/10 to-transparent anim-flip-shadow" />
                      </div>
                      {/* Back face: incoming right page */}
                      <div className="flip-face flip-face-back absolute inset-0 overflow-hidden rounded-r-[3px]">
                        <PageSheet
                          page={getPage(flipState.toIndex + 1)}
                          totalPages={pages.length}
                          settings={settings}
                          paddingPx={paddingPx}
                          widthPx={pageWidthPx}
                          heightPx={pageHeightPx}
                          side="right"
                        />
                        <div className="absolute inset-0 bg-gradient-to-l from-black/20 via-black/8 to-transparent anim-flip-shadow" />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Single Page Static Base */}
                  <div className={`relative overflow-hidden ${isExactDeviceFill ? 'rounded-none' : 'rounded-[3px]'}`}>
                    <PageSheet
                      page={singleBasePage}
                      totalPages={pages.length}
                      settings={settings}
                      paddingPx={paddingPx}
                      widthPx={pageWidthPx}
                      heightPx={pageHeightPx}
                      side="single"
                    />
                    {flipState && !flipState.isSpread && (
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 ${
                          flipState.direction === 'forward'
                            ? 'anim-single-under-shadow-forward'
                            : 'anim-single-under-shadow-backward'
                        }`}
                      />
                    )}
                  </div>

                  {/* Single Page Animated Turning Leaf */}
                  {flipState && !flipState.isSpread && (
                    <div
                      className={`pointer-events-none absolute inset-0 z-20 overflow-hidden ${
                        isExactDeviceFill ? 'rounded-none' : 'rounded-[3px]'
                      } ${
                        flipState.direction === 'forward'
                          ? 'anim-flip-forward-single'
                          : 'anim-flip-backward-single'
                      }`}
                    >
                      <PageSheet
                        page={singleFlipPage}
                        totalPages={pages.length}
                        settings={settings}
                        paddingPx={paddingPx}
                        widthPx={pageWidthPx}
                        heightPx={pageHeightPx}
                        side="single"
                      />
                      {/* Sweeping ambient light curl sheen across bending paper */}
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 ${
                          flipState.direction === 'forward'
                            ? 'anim-curl-sheen-forward'
                            : 'anim-curl-sheen-backward'
                        }`}
                      />
                      {/* Subtle thick-paper edge highlight along outer turning margin */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-0 w-[2px]"
                        style={{
                          background: palette.isDark
                            ? 'linear-gradient(to left, rgba(255,255,255,0.18), transparent)'
                            : 'linear-gradient(to left, rgba(28,26,24,0.14), rgba(255,255,255,0.4))',
                        }}
                      />
                    </div>
                  )}
                </>
              )}

              {/* Direct edge click/tap zones for natural page flipping */}
              {canGoPrev && (
                <button
                  type="button"
                  onClick={() => triggerTurn('backward')}
                  aria-label="Turn to previous page"
                  className="cursor-w-resize absolute inset-y-0 left-0 w-[24%] z-10 bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B2E1B]/40"
                />
              )}
              {canGoNext && (
                <button
                  type="button"
                  onClick={() => triggerTurn('forward')}
                  aria-label="Turn to next page"
                  className="cursor-e-resize absolute inset-y-0 right-0 w-[24%] z-10 bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B2E1B]/40"
                />
              )}
            </div>
          </div>
        </div>

        {/* Next Page Button (right side on desktop) */}
        <button
          type="button"
          onClick={() => triggerTurn('forward')}
          disabled={!canGoNext || Boolean(flipState)}
          aria-label="Next page"
          className={`hidden sm:flex cursor-pointer absolute ${
            isExactDeviceFill ? 'right-3' : 'right-0 lg:right-2'
          } z-20 h-11 w-11 items-center justify-center rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3]/95 dark:bg-[#1B1815]/95 text-[#1B1815] dark:text-[#EDE7DC] shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B2E1B] ${
            canGoNext
              ? 'opacity-85 hover:opacity-100 hover:border-[#8B2E1B] dark:hover:border-[#D47254] hover:text-[#8B2E1B] dark:hover:text-[#D47254]'
              : 'opacity-25 cursor-not-allowed'
          }`}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Scrubber & Bottom Navigation Bar */}
      <div
        className={
          isFullscreen
            ? 'w-full px-3 sm:px-6 py-2 border-t border-[#D8D1C4] dark:border-[#2C2722] bg-[#F4F1EA] dark:bg-[#141210] shrink-0 z-30'
            : 'mx-auto w-full max-w-[780px] pt-2 shrink-0'
        }
      >
        <div className={isFullscreen ? 'mx-auto max-w-[780px]' : ''}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => triggerTurn('backward')}
            disabled={!canGoPrev || Boolean(flipState)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <div className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
            <input
              type="range"
              min={1}
              max={Math.max(1, pages.length)}
              step={1}
              value={Math.min(pages.length, normalizedIndex + 1)}
              onChange={(e) => jumpToPage(Number(e.target.value))}
              aria-label="Jump to page"
              className="folio-range w-full"
            />
            <div className="flex items-center justify-center text-[12px] text-[#625B52] dark:text-[#A49B8F] font-mono tabular-nums">
              <span>{pageRangeLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => triggerTurn('forward')}
            disabled={!canGoNext || Boolean(flipState)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-[3px] border border-[#C8BFB0] dark:border-[#3A332C] bg-[#FAF8F3] dark:bg-[#1B1815] px-3 py-1.5 text-[13px] font-medium text-[#1B1815] dark:text-[#EDE7DC] transition-colors hover:border-[#8B2E1B] dark:hover:border-[#D47254] disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick actions footer (hidden in fullscreen for clean edge-to-edge reading) */}
        {!isFullscreen && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-[#D8D1C4] dark:border-[#2C2722] pt-4 text-[13px]">
          <button
            type="button"
            onClick={() => onChangeView('editor')}
            className="cursor-pointer font-medium text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC] transition-colors"
          >
            Edit text
          </button>
          <span className="text-[#C8BFB0] dark:text-[#3A332C]" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onChangeView('formats')}
            className="cursor-pointer font-medium text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC] transition-colors"
          >
            Change Size for Other Devices
          </button>
          <span className="text-[#C8BFB0] dark:text-[#3A332C]" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onTriggerUpload}
            className="cursor-pointer font-medium text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC] transition-colors"
          >
            Add New
          </button>
          <span className="text-[#C8BFB0] dark:text-[#3A332C]" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onReturnHome}
            className="cursor-pointer font-medium text-[#625B52] dark:text-[#A49B8F] hover:text-[#1B1815] dark:hover:text-[#EDE7DC] transition-colors"
          >
            Try Another
          </button>
          <span className="text-[#C8BFB0] dark:text-[#3A332C]" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onDownloadFormat(settings.formatId)}
            className="cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#8B2E1B] dark:text-[#D47254] hover:underline underline-offset-4 transition-colors"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download {activeFormatSpec.label} PDF ({activeFormatSpec.widthMm}×{activeFormatSpec.heightMm}mm)</span>
          </button>
        </div>
        )}
        </div>
      </div>
    </main>
  );
}
