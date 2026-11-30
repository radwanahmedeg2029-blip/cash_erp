import { jsPDF } from 'jspdf';
import { formatDateTime } from '../utils/formatters';

export interface ReportSummaryItem {
  label: string;
  value: string;
  tone?: 'default' | 'primary' | 'positive' | 'negative' | 'warning';
}

export interface ReportTableColumn {
  header: string;
  widthRatio: number; // Sum across columns should be 1.0
  align?: 'right' | 'center' | 'left';
}

export interface ReportExportPayload {
  fileName: string;
  reportTitle: string;
  subtitle: string;
  filtersSummary: string[];
  generatedBy: string;
  summaryItems: ReportSummaryItem[];
  columns: ReportTableColumn[];
  rows: string[][];
  footerTotalsLine?: string;
}

function truncateTextToFit(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const safeText = text || '—';
  if (ctx.measureText(safeText).width <= maxWidth) return safeText;
  const ellipsis = '…';
  let low = 0;
  let high = safeText.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = safeText.slice(0, mid) + ellipsis;
    if (ctx.measureText(candidate).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return safeText.slice(0, Math.max(1, low)) + ellipsis;
}

/**
 * Generates a crisp, multi-page A4 Arabic RTL PDF document using Canvas2D with
 * the loaded Cairo webfont so Arabic letter shaping and RTL alignment render
 * identically across Chrome, Safari, and Edge without HTML/CSS parser issues.
 */
export async function exportReportToPdf(payload: ReportExportPayload): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  // A4 logical dimensions at ~110 DPI for clean crispness (scaled 2x on backing store)
  const PAGE_W = 840;
  const PAGE_H = 1188;
  const SCALE = 2;
  const MARGIN = 44;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const ROW_H = 34;
  const HEADER_ROW_H = 38;
  const FOOTER_H = 44;
  const MAX_Y = PAGE_H - MARGIN - FOOTER_H;

  const fontFamily = '"Cairo", system-ui, sans-serif';
  const generatedAt = formatDateTime(new Date().toISOString());

  const pages: HTMLCanvasElement[] = [];

  const createPageCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W * SCALE;
    canvas.height = PAGE_H * SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تهيئة محرك إنشاء ملف PDF.');
    }
    ctx.scale(SCALE, SCALE);
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';

    // White page background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    pages.push(canvas);
    return { canvas, ctx };
  };

  const drawPageHeader = (ctx: CanvasRenderingContext2D, isFirstPage: boolean): number => {
    let y = MARGIN;

    if (isFirstPage) {
      // Royal Blue Institutional Header Banner
      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.roundRect(MARGIN, y, CONTENT_W, 84, 10);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 22px ${fontFamily}`;
      ctx.textAlign = 'right';
      ctx.fillText(payload.reportTitle, PAGE_W - MARGIN - 20, y + 32);

      ctx.fillStyle = '#DBEAFE';
      ctx.font = `500 13px ${fontFamily}`;
      ctx.fillText(`خزينة الميدان — ${payload.subtitle}`, PAGE_W - MARGIN - 20, y + 60);

      // Left-side generation metadata inside header
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E0E7FF';
      ctx.font = `500 12px ${fontFamily}`;
      ctx.fillText(`تاريخ الإصدار: ${generatedAt}`, MARGIN + 20, y + 32);
      ctx.fillText(`بواسطة: ${payload.generatedBy}`, MARGIN + 20, y + 56);

      y += 98;

      // Filters bar
      if (payload.filtersSummary.length > 0) {
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(MARGIN, y, CONTENT_W, 36, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.font = `600 12px ${fontFamily}`;
        ctx.textAlign = 'right';
        const filtersLine = `نطاق التقرير: ${payload.filtersSummary.join('   ·   ')}`;
        ctx.fillText(
          truncateTextToFit(ctx, filtersLine, CONTENT_W - 28),
          PAGE_W - MARGIN - 14,
          y + 18
        );
        y += 48;
      }

      // Summary KPI Grid
      if (payload.summaryItems.length > 0) {
        const count = payload.summaryItems.length;
        const gap = 12;
        const boxW = (CONTENT_W - gap * (count - 1)) / count;
        const boxH = 66;

        payload.summaryItems.forEach((item, idx) => {
          // Place RTL from right to left
          const boxX = PAGE_W - MARGIN - (idx + 1) * boxW - idx * gap;
          ctx.fillStyle = item.tone === 'primary' ? '#EFF6FF' : '#F8FAFC';
          ctx.strokeStyle = item.tone === 'primary' ? '#BFDBFE' : '#E2E8F0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(boxX, y, boxW, boxH, 8);
          ctx.fill();
          ctx.stroke();

          ctx.textAlign = 'right';
          ctx.fillStyle = '#64748B';
          ctx.font = `600 11px ${fontFamily}`;
          ctx.fillText(
            truncateTextToFit(ctx, item.label, boxW - 20),
            boxX + boxW - 12,
            y + 21
          );

          const valueColor =
            item.tone === 'primary'
              ? '#1D4ED8'
              : item.tone === 'positive'
              ? '#15803D'
              : item.tone === 'negative'
              ? '#B91C1C'
              : item.tone === 'warning'
              ? '#B45309'
              : '#0F172A';

          ctx.fillStyle = valueColor;
          ctx.font = `700 15px ${fontFamily}`;
          ctx.fillText(
            truncateTextToFit(ctx, item.value, boxW - 20),
            boxX + boxW - 12,
            y + 46
          );
        });

        y += boxH + 18;
      }
    } else {
      // Continuation compact header
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 15px ${fontFamily}`;
      ctx.textAlign = 'right';
      ctx.fillText(`${payload.reportTitle} (تابع)`, PAGE_W - MARGIN, y + 12);

      ctx.fillStyle = '#64748B';
      ctx.font = `500 11px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(generatedAt, MARGIN, y + 12);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y + 28);
      ctx.lineTo(PAGE_W - MARGIN, y + 28);
      ctx.stroke();

      y += 40;
    }

    return y;
  };

  // Compute RTL column X edges (right to left)
  const totalRatio = payload.columns.reduce((sum, c) => sum + c.widthRatio, 0) || 1;
  const colRects: Array<{ x: number; w: number; align: 'right' | 'center' | 'left' }> = [];
  let cursorRight = PAGE_W - MARGIN;
  for (const col of payload.columns) {
    const w = (col.widthRatio / totalRatio) * CONTENT_W;
    cursorRight -= w;
    colRects.push({
      x: cursorRight,
      w,
      align: col.align || 'right',
    });
  }

  const drawTableHeader = (ctx: CanvasRenderingContext2D, y: number): number => {
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(MARGIN, y, CONTENT_W, HEADER_ROW_H, [6, 6, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 12px ${fontFamily}`;

    payload.columns.forEach((col, i) => {
      const rect = colRects[i];
      const pad = 10;
      if (rect.align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(
          truncateTextToFit(ctx, col.header, rect.w - pad * 2),
          rect.x + rect.w / 2,
          y + HEADER_ROW_H / 2
        );
      } else if (rect.align === 'left') {
        ctx.textAlign = 'left';
        ctx.fillText(
          truncateTextToFit(ctx, col.header, rect.w - pad * 2),
          rect.x + pad,
          y + HEADER_ROW_H / 2
        );
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(
          truncateTextToFit(ctx, col.header, rect.w - pad * 2),
          rect.x + rect.w - pad,
          y + HEADER_ROW_H / 2
        );
      }
    });

    return y + HEADER_ROW_H;
  };

  let { ctx } = createPageCanvas();
  let y = drawPageHeader(ctx, true);
  y = drawTableHeader(ctx, y);

  if (payload.rows.length === 0) {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.fillRect(MARGIN, y, CONTENT_W, 52);
    ctx.strokeRect(MARGIN, y, CONTENT_W, 52);

    ctx.fillStyle = '#64748B';
    ctx.font = `600 13px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('لا توجد بيانات مطابقة لمعايير التصفية المحددة.', PAGE_W / 2, y + 26);
    y += 52;
  } else {
    payload.rows.forEach((row, rowIndex) => {
      if (y + ROW_H > MAX_Y) {
        const next = createPageCanvas();
        ctx = next.ctx;
        y = drawPageHeader(ctx, false);
        y = drawTableHeader(ctx, y);
      }

      ctx.fillStyle = rowIndex % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(MARGIN, y, CONTENT_W, ROW_H);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y + ROW_H);
      ctx.lineTo(PAGE_W - MARGIN, y + ROW_H);
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = `500 11.5px ${fontFamily}`;

      row.forEach((cellValue, colIndex) => {
        const rect = colRects[colIndex];
        if (!rect) return;
        const pad = 10;
        const fitted = truncateTextToFit(ctx, cellValue, rect.w - pad * 2);

        if (rect.align === 'center') {
          ctx.textAlign = 'center';
          ctx.fillText(fitted, rect.x + rect.w / 2, y + ROW_H / 2);
        } else if (rect.align === 'left') {
          ctx.textAlign = 'left';
          ctx.fillText(fitted, rect.x + pad, y + ROW_H / 2);
        } else {
          ctx.textAlign = 'right';
          ctx.fillText(fitted, rect.x + rect.w - pad, y + ROW_H / 2);
        }
      });

      y += ROW_H;
    });
  }

  // Optional totals footer line below table
  if (payload.footerTotalsLine) {
    if (y + 44 > MAX_Y) {
      const next = createPageCanvas();
      ctx = next.ctx;
      y = drawPageHeader(ctx, false);
    }

    ctx.fillStyle = '#EFF6FF';
    ctx.strokeStyle = '#BFDBFE';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(MARGIN, y + 10, CONTENT_W, 36, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E3A8A';
    ctx.font = `700 12px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(
      truncateTextToFit(ctx, payload.footerTotalsLine, CONTENT_W - 24),
      PAGE_W - MARGIN - 12,
      y + 28
    );
  }

  // Draw page footers across all generated pages
  const totalPages = pages.length;
  pages.forEach((canvas, idx) => {
    const pageCtx = canvas.getContext('2d');
    if (!pageCtx) return;

    const footerY = PAGE_H - MARGIN - 12;
    pageCtx.strokeStyle = '#E2E8F0';
    pageCtx.lineWidth = 1;
    pageCtx.beginPath();
    pageCtx.moveTo(MARGIN, footerY - 16);
    pageCtx.lineTo(PAGE_W - MARGIN, footerY - 16);
    pageCtx.stroke();

    pageCtx.fillStyle = '#64748B';
    pageCtx.font = `500 11px ${fontFamily}`;
    pageCtx.textAlign = 'right';
    pageCtx.fillText('خزينة الميدان — نظام إدارة التحصيلات والخزينة', PAGE_W - MARGIN, footerY);

    pageCtx.textAlign = 'left';
    pageCtx.fillText(`صفحة ${idx + 1} من ${totalPages}`, MARGIN, footerY);
  });

  // Assemble PDF via jsPDF
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  pages.forEach((canvas, idx) => {
    if (idx > 0) doc.addPage();
    const imgData = canvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeFileName = payload.fileName.endsWith('.pdf')
    ? payload.fileName
    : `${payload.fileName}.pdf`;
  doc.save(safeFileName);
}

export function buildFormattedShareText(payload: ReportExportPayload): string {
  const lines: string[] = [];
  lines.push(`*${payload.reportTitle}*`);
  lines.push(`خزينة الميدان — ${payload.subtitle}`);
  if (payload.filtersSummary.length > 0) {
    lines.push(`الفلاتر: ${payload.filtersSummary.join(' | ')}`);
  }
  lines.push('────────────────────');
  payload.summaryItems.forEach((item) => {
    lines.push(`• ${item.label}: ${item.value}`);
  });

  if (payload.rows.length > 0) {
    lines.push('────────────────────');
    lines.push(`أبرز العمليات (${Math.min(payload.rows.length, 8)} من ${payload.rows.length}):`);
    payload.rows.slice(0, 8).forEach((row, idx) => {
      lines.push(`${idx + 1}. ${row.filter(Boolean).join(' — ')}`);
    });
    if (payload.rows.length > 8) {
      lines.push(`... بالإضافة إلى ${payload.rows.length - 8} عمليات أخرى.`);
    }
  }

  if (payload.footerTotalsLine) {
    lines.push('────────────────────');
    lines.push(payload.footerTotalsLine);
  }

  lines.push(`تاريخ التقرير: ${formatDateTime(new Date().toISOString())}`);
  return lines.join('\n');
}

export function buildWhatsAppShareHref(payload: ReportExportPayload): string {
  const text = buildFormattedShareText(payload);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildEmailShareHref(payload: ReportExportPayload): string {
  const subject = `${payload.reportTitle} — خزينة الميدان`;
  const body = buildFormattedShareText(payload).replace(/\*/g, '');
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
