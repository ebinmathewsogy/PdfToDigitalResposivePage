import type { jsPDF } from 'jspdf';
import {
  DEVICE_FORMATS,
  FONT_SCALE_FACTORS,
  MARGIN_SCALE_FACTORS,
  PAPER_PALETTES,
  slugifyFileName,
} from '@/src/lib/deviceFormats';
import { blocksToEditableText } from '@/src/lib/pdfExtractor';
import type { BookSettings, DeviceFormatId, ParsedDocument } from '@/src/types/document';

function paintPageBackground(
  pdf: jsPDF,
  widthMm: number,
  heightMm: number,
  rgb: [number, number, number]
) {
  pdf.setFillColor(rgb[0], rgb[1], rgb[2]);
  pdf.rect(0, 0, widthMm, heightMm, 'F');
}

/**
 * Recolors white-background equation PNGs to blend seamlessly onto Dark Mode PDF pages.
 */
function adaptEquationForDarkPdf(
  dataUrl: string,
  bgRgb: [number, number, number],
  fgRgb: [number, number, number]
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 300;
        const h = img.naturalHeight || img.height || 80;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          // t=0 for white background -> bgRgb, t=1 for black ink -> fgRgb
          const t = Math.min(1, Math.max(0, 1 - lum));
          d[i] = Math.round(bgRgb[0] + (fgRgb[0] - bgRgb[0]) * t);
          d[i + 1] = Math.round(bgRgb[1] + (fgRgb[1] - bgRgb[1]) * t);
          d[i + 2] = Math.round(bgRgb[2] + (fgRgb[2] - bgRgb[2]) * t);
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function addRunningElements(
  pdf: jsPDF,
  pageIndex: number,
  totalPages: number,
  title: string,
  widthMm: number,
  heightMm: number,
  marginLeft: number,
  marginRight: number,
  marginTop: number,
  marginBottom: number,
  settings: BookSettings,
  fontName: 'times' | 'helvetica'
) {
  const palette = PAPER_PALETTES[settings.paperTheme];
  const isCover = settings.includeCoverPage && pageIndex === 1;
  if (isCover) return;

  pdf.setTextColor(...palette.pdfMutedRgb);
  pdf.setDrawColor(...palette.pdfRuleRgb);
  pdf.setLineWidth(0.2);

  if (settings.showRunningHeader) {
    const headerFontPt = settings.formatId === 'phone' ? 7 : 7.5;
    pdf.setFont(fontName, 'normal');
    pdf.setFontSize(headerFontPt);
    const maxTitleWidth = widthMm - marginLeft - marginRight;
    const shortTitle =
      pdf.getTextWidth(title) > maxTitleWidth
        ? `${title.slice(0, 42).trim()}…`
        : title;
    const headerY = Math.max(7, marginTop * 0.56);
    pdf.text(shortTitle, widthMm / 2, headerY, { align: 'center' });
    pdf.line(marginLeft, headerY + 2.2, widthMm - marginRight, headerY + 2.2);
  }

  if (settings.showPageNumbers) {
    const footerY = Math.min(heightMm - 5.5, heightMm - marginBottom * 0.45);
    pdf.setFont(fontName, 'normal');
    pdf.setFontSize(settings.formatId === 'phone' ? 7.5 : 8);
    pdf.text(`${pageIndex} / ${totalPages}`, widthMm / 2, footerY, { align: 'center' });
  }
}

/**
 * Generates and downloads a real, reflowed PDF tailored to the exact physical
 * dimensions of Phone, Tablet, Laptop, or Mac displays.
 */
export async function exportResponsivePdf(
  doc: ParsedDocument,
  settings: BookSettings,
  targetFormatId?: DeviceFormatId
): Promise<{ fileName: string; pageCount: number }> {
  const { jsPDF: JsPdfConstructor } = await import('jspdf');
  const formatId = targetFormatId ?? settings.formatId;
  const spec = DEVICE_FORMATS[formatId];
  const palette = PAPER_PALETTES[settings.paperTheme];
  const fontScale = FONT_SCALE_FACTORS[settings.fontScale].factor;
  const marginScale = MARGIN_SCALE_FACTORS[settings.marginScale].factor;

  const pdfFont: 'times' | 'helvetica' = settings.fontFamily === 'serif' ? 'times' : 'helvetica';

  const marginTop = Math.round(spec.baseMarginMm.top * (0.85 + (marginScale - 1) * 0.55) * 10) / 10;
  const marginBottom = Math.round(spec.baseMarginMm.bottom * (0.85 + (marginScale - 1) * 0.55) * 10) / 10;
  const marginLeft = Math.round(spec.baseMarginMm.left * marginScale * 10) / 10;
  const marginRight = Math.round(spec.baseMarginMm.right * marginScale * 10) / 10;

  const usableWidth = Math.max(40, spec.widthMm - marginLeft - marginRight);
  const topLimit = marginTop + (settings.showRunningHeader ? 3.5 : 0);
  const bottomLimit = spec.heightMm - marginBottom - (settings.showPageNumbers ? 3 : 0);

  const pdf = new JsPdfConstructor({
    orientation: spec.orientation,
    unit: 'mm',
    format: [spec.widthMm, spec.heightMm],
    compress: true,
  });

  pdf.setProperties({
    title: doc.title,
    author: doc.author || 'Folio Edition',
    subject: `${spec.label} Edition (${spec.widthMm} × ${spec.heightMm} mm)`,
    creator: 'Folio',
  });

  const bodyPt = spec.basePdfFontPt * fontScale;
  const bodyLineMm = bodyPt * 0.352778 * 1.56;
  const headingPt = bodyPt * 1.48;
  const headingLineMm = headingPt * 0.352778 * 1.28;
  const subPt = bodyPt * 1.15;
  const subLineMm = subPt * 0.352778 * 1.35;
  const quotePt = bodyPt * 1.02;
  const quoteLineMm = quotePt * 0.352778 * 1.54;

  const sectionHeadersByPage = new Map<number, string>();
  let currentSection = doc.title;

  // Initial page background
  paintPageBackground(pdf, spec.widthMm, spec.heightMm, palette.pdfBgRgb);

  let currentPageNumber = 1;
  let cursorY = topLimit;

  const startNewPage = () => {
    pdf.addPage([spec.widthMm, spec.heightMm], spec.orientation);
    currentPageNumber += 1;
    paintPageBackground(pdf, spec.widthMm, spec.heightMm, palette.pdfBgRgb);
    sectionHeadersByPage.set(currentPageNumber, currentSection);
    cursorY = topLimit;
  };

  // Optional clean editorial cover page
  if (settings.includeCoverPage) {
    const centerX = spec.widthMm / 2;
    const titlePt = Math.min(spec.id === 'phone' ? 20 : 28, bodyPt * 2.1);
    const ruleHalfW = Math.min(24, usableWidth * 0.28);

    pdf.setDrawColor(...palette.pdfRuleRgb);
    pdf.setLineWidth(0.35);

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(spec.id === 'phone' ? 7.5 : 8.5);
    pdf.setTextColor(...palette.pdfMutedRgb);
    pdf.text(
      `${spec.label.toUpperCase()} EDITION  ·  ${spec.widthMm} × ${spec.heightMm} MM`,
      centerX,
      spec.heightMm * 0.24,
      { align: 'center' }
    );

    pdf.setFont(pdfFont, 'bold');
    pdf.setFontSize(titlePt);
    pdf.setTextColor(...palette.pdfTextRgb);
    const titleLines = pdf.splitTextToSize(doc.title, usableWidth * 0.88) as string[];
    const titleLineMm = titlePt * 0.352778 * 1.24;
    const titleStartY = spec.heightMm * 0.4 - (titleLines.length - 1) * (titleLineMm / 2);
    pdf.text(titleLines, centerX, titleStartY, { align: 'center' });

    const afterTitleY = titleStartY + titleLines.length * titleLineMm + 5;
    pdf.line(centerX - ruleHalfW, afterTitleY, centerX + ruleHalfW, afterTitleY);

    if (doc.author) {
      pdf.setFont(pdfFont, 'italic');
      pdf.setFontSize(Math.max(10, bodyPt * 1.08));
      pdf.setTextColor(...palette.pdfMutedRgb);
      pdf.text(doc.author, centerX, afterTitleY + 9, { align: 'center' });
    }

    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(...palette.pdfMutedRgb);
    pdf.text('Typeset for screen reading with Folio', centerX, spec.heightMm * 0.84, {
      align: 'center',
    });

    startNewPage();
  } else {
    sectionHeadersByPage.set(1, doc.title);
  }

  // Render document blocks across pages
  for (let i = 0; i < doc.blocks.length; i++) {
    const block = doc.blocks[i];

    if (block.type === 'figure' && block.imageDataUrl) {
      const natW = block.imageWidth || 300;
      const natH = block.imageHeight || 160;
      const aspect = natW / Math.max(1, natH);
      const isEq = block.figureKind === 'equation';
      const maxH = isEq ? Math.min(48, (bottomLimit - topLimit) * 0.34) : (bottomLimit - topLimit) * 0.65;
      const maxW = isEq ? usableWidth * 0.94 : usableWidth;

      let drawW = isEq ? Math.min(maxW, Math.max(38, natW * 0.14)) : maxW;
      let drawH = drawW / Math.max(0.15, aspect);
      if (drawH > maxH) {
        drawH = Math.max(12, maxH);
        drawW = Math.min(maxW, drawH * aspect);
      }

      const gapBefore = cursorY > topLimit + 1 ? 4.5 : 1;
      if (cursorY > topLimit + 1 && cursorY + gapBefore + drawH > bottomLimit) {
        startNewPage();
      } else {
        cursorY += gapBefore;
      }

      const imgX = marginLeft + (usableWidth - drawW) / 2;
      try {
        const imgSrc =
          palette.isDark && isEq
            ? await adaptEquationForDarkPdf(block.imageDataUrl, palette.pdfBgRgb, palette.pdfTextRgb)
            : block.imageDataUrl;
        pdf.addImage(imgSrc, 'PNG', imgX, cursorY, drawW, drawH, undefined, 'FAST');
      } catch {
        // Skip image if jsPDF rejects an unusual data URL
      }
      cursorY += drawH + 4;
      continue;
    }

    if (block.type === 'divider') {
      if (cursorY > topLimit + 4 && cursorY + 8 <= bottomLimit) {
        pdf.setDrawColor(...palette.pdfRuleRgb);
        pdf.setLineWidth(0.25);
        pdf.line(spec.widthMm / 2 - 12, cursorY + 4, spec.widthMm / 2 + 12, cursorY + 4);
        cursorY += 9;
      }
      continue;
    }

    if (block.type === 'heading') {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(headingPt);
      const lines = pdf.splitTextToSize(block.text, usableWidth) as string[];
      const gapBefore = cursorY > topLimit + 1 ? headingLineMm * 0.95 : 0;
      const needed = gapBefore + lines.length * headingLineMm + bodyLineMm * 2.4;

      if (cursorY > topLimit + 1 && cursorY + needed > bottomLimit) {
        startNewPage();
      } else {
        cursorY += gapBefore;
      }

      currentSection = block.text;
      if (cursorY <= topLimit + 2) {
        sectionHeadersByPage.set(currentPageNumber, currentSection);
      }

      pdf.setTextColor(...palette.pdfTextRgb);
      for (const line of lines) {
        pdf.text(line, marginLeft, cursorY + headingPt * 0.352778 * 0.8);
        cursorY += headingLineMm;
      }
      cursorY += bodyLineMm * 0.45;
      continue;
    }

    if (block.type === 'subheading') {
      pdf.setFont(pdfFont, 'bold');
      pdf.setFontSize(subPt);
      const lines = pdf.splitTextToSize(block.text, usableWidth) as string[];
      const gapBefore = cursorY > topLimit + 1 ? subLineMm * 0.72 : 0;
      const needed = gapBefore + lines.length * subLineMm + bodyLineMm * 2.0;

      if (cursorY > topLimit + 1 && cursorY + needed > bottomLimit) {
        startNewPage();
      } else {
        cursorY += gapBefore;
      }

      pdf.setTextColor(...palette.pdfTextRgb);
      for (const line of lines) {
        pdf.text(line, marginLeft, cursorY + subPt * 0.352778 * 0.8);
        cursorY += subLineMm;
      }
      cursorY += bodyLineMm * 0.3;
      continue;
    }

    if (block.type === 'quote') {
      pdf.setFont(pdfFont, 'italic');
      pdf.setFontSize(quotePt);
      const indent = 6;
      const lines = pdf.splitTextToSize(block.text, usableWidth - indent * 2) as string[];
      if (cursorY > topLimit + 1) cursorY += bodyLineMm * 0.55;

      pdf.setTextColor(...palette.pdfMutedRgb);
      for (const line of lines) {
        if (cursorY + quoteLineMm > bottomLimit) {
          startNewPage();
          pdf.setFont(pdfFont, 'italic');
          pdf.setFontSize(quotePt);
          pdf.setTextColor(...palette.pdfMutedRgb);
        }
        pdf.text(line, marginLeft + indent, cursorY + quotePt * 0.352778 * 0.8);
        cursorY += quoteLineMm;
      }
      cursorY += bodyLineMm * 0.55;
      continue;
    }

    // Standard body paragraph
    pdf.setFont(pdfFont, 'normal');
    pdf.setFontSize(bodyPt);
    pdf.setTextColor(...palette.pdfTextRgb);
    const lines = pdf.splitTextToSize(block.text, usableWidth) as string[];

    for (let li = 0; li < lines.length; li++) {
      if (cursorY + bodyLineMm > bottomLimit) {
        startNewPage();
        pdf.setFont(pdfFont, 'normal');
        pdf.setFontSize(bodyPt);
        pdf.setTextColor(...palette.pdfTextRgb);
      }

      const lineText = lines[li];
      const isLastLine = li === lines.length - 1;
      const baselineY = cursorY + bodyPt * 0.352778 * 0.82;

      if (settings.justifyText && !isLastLine && lineText.includes(' ')) {
        pdf.text(lineText, marginLeft, baselineY, {
          align: 'justify',
          maxWidth: usableWidth,
        });
      } else {
        pdf.text(lineText, marginLeft, baselineY);
      }
      cursorY += bodyLineMm;
    }

    cursorY += bodyLineMm * 0.42;
  }

  // Stamp running headers and page numbers across all pages
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    const sectionLabel = sectionHeadersByPage.get(p) ?? doc.title;
    addRunningElements(
      pdf,
      p,
      totalPages,
      sectionLabel,
      spec.widthMm,
      spec.heightMm,
      marginLeft,
      marginRight,
      marginTop,
      marginBottom,
      settings,
      pdfFont
    );
  }

  const themeSuffix = palette.isDark ? '-dark' : '';
  const fileName = `${slugifyFileName(doc.title)}-${formatId}${themeSuffix}.pdf`;
  pdf.save(fileName);
  return { fileName, pageCount: totalPages };
}

export function downloadPlainText(doc: ParsedDocument): string {
  const content = `${doc.title}${doc.author ? `\nby ${doc.author}` : ''}\n\n${blocksToEditableText(doc.blocks)}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const fileName = `${slugifyFileName(doc.title)}.txt`;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}
