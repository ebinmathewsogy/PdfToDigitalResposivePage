import { PAPER_PALETTES } from '@/src/lib/deviceFormats';
import type { BookSettings, ReflowedPage } from '@/src/types/document';

interface PageSheetProps {
  page: ReflowedPage | null;
  totalPages: number;
  settings: BookSettings;
  paddingPx: { top: number; right: number; bottom: number; left: number };
  widthPx: number;
  heightPx: number;
  side?: 'left' | 'right' | 'single';
}

export function PageSheet({
  page,
  totalPages,
  settings,
  paddingPx,
  widthPx,
  heightPx,
  side = 'single',
}: PageSheetProps) {
  const palette = PAPER_PALETTES[settings.paperTheme];
  const fontClass = settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans';

  const spineShadowClass =
    side === 'left'
      ? palette.isDark
        ? 'book-spine-left-dark'
        : 'book-spine-left'
      : side === 'right'
        ? palette.isDark
          ? 'book-spine-right-dark'
          : 'book-spine-right'
        : '';

  // Blank trailing/verso sheet when spread has an odd page count
  if (!page) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden select-none ${fontClass}`}
        style={{
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          backgroundColor: palette.pageBg,
          color: palette.pageText,
        }}
      >
        {spineShadowClass && (
          <div className={`pointer-events-none absolute inset-0 ${spineShadowClass}`} aria-hidden="true" />
        )}
      </div>
    );
  }

  // Dedicated Cover Page layout
  if (page.kind === 'cover') {
    const isNarrow = widthPx < 360;
    const isLandscape = widthPx > heightPx;

    return (
      <div
        className={`relative shrink-0 overflow-hidden flex flex-col justify-between ${fontClass}`}
        style={{
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          backgroundColor: palette.pageBg,
          color: palette.pageText,
          paddingTop: `${Math.max(36, paddingPx.top)}px`,
          paddingRight: `${Math.max(28, paddingPx.right)}px`,
          paddingBottom: `${Math.max(34, paddingPx.bottom)}px`,
          paddingLeft: `${Math.max(28, paddingPx.left)}px`,
        }}
      >
        {/* Top edition label */}
        <div
          className="text-center font-mono text-[10.5px] tracking-[0.06em]"
          style={{ color: palette.pageMuted }}
        >
          {page.coverMeta}
        </div>

        {/* Centered title block */}
        <div className="my-auto py-4 text-center">
          <h2
            className="font-semibold tracking-[-0.02em] leading-[1.18] mx-auto"
            style={{
              fontSize: isNarrow ? '22px' : isLandscape ? '26px' : '28px',
              maxWidth: isLandscape ? '78%' : '92%',
              textWrap: 'balance',
              color: palette.pageText,
            }}
          >
            {page.coverTitle}
          </h2>

          <div
            className="mx-auto my-5 h-px"
            style={{
              width: isNarrow ? '52px' : '72px',
              backgroundColor: palette.pageRule,
            }}
          />

          {page.coverAuthor ? (
            <p
              className="italic text-[14.5px]"
              style={{ color: palette.pageMuted }}
            >
              {page.coverAuthor}
            </p>
          ) : (
            <p
              className="text-[12px]"
              style={{ color: palette.pageMuted }}
            >
              Digital Book Edition
            </p>
          )}

          {page.coverExcerpt && !isLandscape && (
            <p
              className="mx-auto mt-7 text-[12px] leading-[1.6] max-w-[260px] opacity-80"
              style={{ color: palette.pageMuted }}
            >
              {page.coverExcerpt}
            </p>
          )}
        </div>

        {/* Bottom colophon */}
        <div
          className="flex items-center justify-center text-[10.5px] font-sans tracking-[0.02em]"
          style={{ color: palette.pageMuted }}
        >
          Folio Edition
        </div>

        {spineShadowClass && (
          <div className={`pointer-events-none absolute inset-0 ${spineShadowClass}`} aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden ${fontClass}`}
      style={{
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        backgroundColor: palette.pageBg,
        color: palette.pageText,
      }}
    >
      {/* Running header */}
      {settings.showRunningHeader && (
        <div
          className="absolute top-0 left-0 right-0 flex flex-col justify-end pointer-events-none"
          style={{
            height: `${Math.max(26, paddingPx.top - 10)}px`,
            paddingLeft: `${paddingPx.left}px`,
            paddingRight: `${paddingPx.right}px`,
          }}
        >
          <div
            className="truncate text-center text-[10px] tracking-[0.02em] pb-1.5 border-b"
            style={{
              color: palette.pageMuted,
              borderColor: palette.pageRule,
            }}
          >
            {page.runningSection}
          </div>
        </div>
      )}

      {/* Paginated text lines */}
      <div
        className="w-full h-full box-border"
        style={{
          paddingTop: `${paddingPx.top}px`,
          paddingRight: `${paddingPx.right}px`,
          paddingBottom: `${paddingPx.bottom}px`,
          paddingLeft: `${paddingPx.left}px`,
        }}
      >
        {page.lines.map((line) => {
          if (line.blockType === 'figure' && line.imageDataUrl) {
            const isEquation = line.figureKind === 'equation';
            return (
              <div
                key={line.id}
                className="flex items-center justify-center w-full"
                style={{
                  marginTop: `${line.spaceBeforePx}px`,
                  height: `${line.lineHeightPx}px`,
                }}
              >
                <img
                  src={line.imageDataUrl}
                  alt={line.text || (isEquation ? 'Equation' : 'Extracted figure')}
                  className="max-w-full max-h-full object-contain rounded-[2px]"
                  style={{
                    width: line.imageWidthPx ? `${line.imageWidthPx}px` : undefined,
                    height: line.imageHeightPx ? `${line.imageHeightPx}px` : undefined,
                    filter: palette.isDark && isEquation ? 'invert(0.92) hue-rotate(180deg)' : undefined,
                    mixBlendMode: palette.isDark && isEquation ? 'screen' : undefined,
                  }}
                />
              </div>
            );
          }

          if (line.blockType === 'divider') {
            return (
              <div
                key={line.id}
                className="flex items-center justify-center"
                style={{
                  marginTop: `${line.spaceBeforePx}px`,
                  height: `${line.lineHeightPx}px`,
                }}
              >
                <span
                  className="block h-px w-12"
                  style={{ backgroundColor: palette.pageRule }}
                />
              </div>
            );
          }

          if (line.blockType === 'heading') {
            return (
              <div
                key={line.id}
                className="font-semibold tracking-[-0.015em] whitespace-pre"
                style={{
                  marginTop: `${line.spaceBeforePx}px`,
                  fontSize: `${line.fontSizePx}px`,
                  lineHeight: `${line.lineHeightPx}px`,
                  height: `${line.lineHeightPx}px`,
                  color: palette.pageText,
                }}
              >
                {line.text}
              </div>
            );
          }

          if (line.blockType === 'subheading') {
            return (
              <div
                key={line.id}
                className="font-semibold tracking-[-0.01em] whitespace-pre"
                style={{
                  marginTop: `${line.spaceBeforePx}px`,
                  fontSize: `${line.fontSizePx}px`,
                  lineHeight: `${line.lineHeightPx}px`,
                  height: `${line.lineHeightPx}px`,
                  color: palette.pageText,
                }}
              >
                {line.text}
              </div>
            );
          }

          if (line.blockType === 'quote') {
            return (
              <div
                key={line.id}
                className="italic whitespace-pre px-3.5"
                style={{
                  marginTop: `${line.spaceBeforePx}px`,
                  fontSize: `${line.fontSizePx}px`,
                  lineHeight: `${line.lineHeightPx}px`,
                  height: `${line.lineHeightPx}px`,
                  color: palette.pageMuted,
                }}
              >
                {line.text}
              </div>
            );
          }

          // Standard paragraph line — exact pixel height guarantees zero clipping across page boundaries
          const shouldJustify =
            settings.justifyText && !line.isLastLineOfBlock && line.text.includes(' ');

          return (
            <div
              key={line.id}
              className="whitespace-pre"
              style={{
                marginTop: `${line.spaceBeforePx}px`,
                fontSize: `${line.fontSizePx}px`,
                lineHeight: `${line.lineHeightPx}px`,
                height: `${line.lineHeightPx}px`,
                color: palette.pageText,
                textAlign: shouldJustify ? 'justify' : 'left',
                textAlignLast: shouldJustify ? 'justify' : 'left',
              }}
            >
              {line.text}
            </div>
          );
        })}
      </div>

      {/* Centered tabular page number */}
      {settings.showPageNumbers && (
        <div
          className="absolute bottom-0 left-0 right-0 flex items-center justify-center pointer-events-none font-mono tabular-nums text-[10.5px]"
          style={{
            height: `${Math.max(26, paddingPx.bottom - 6)}px`,
            color: palette.pageMuted,
          }}
        >
          {page.pageNumber} / {totalPages}
        </div>
      )}

      {/* Book center spine depth shadow */}
      {spineShadowClass && (
        <div className={`pointer-events-none absolute inset-0 ${spineShadowClass}`} aria-hidden="true" />
      )}
    </div>
  );
}
