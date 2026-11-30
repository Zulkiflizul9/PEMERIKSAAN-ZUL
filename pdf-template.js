import {
  A4_WIDTH_MM,
  A4_HEIGHT_MM,
  MARKER_CENTERS_MM,
  MARKER_SPEC_MM,
  computeSheetLayout
} from './omr-layout.js';

/**
 * Draw a concentric square fiducial marker centered at (cx, cy).
 */
function drawCornerMarker(doc, cx, cy) {
  const { outerSize, middleSize, innerSize } = MARKER_SPEC_MM;
  // Outer black square
  doc.setFillColor(0, 0, 0);
  doc.rect(cx - outerSize / 2, cy - outerSize / 2, outerSize, outerSize, 'F');
  // Middle white square
  doc.setFillColor(255, 255, 255);
  doc.rect(cx - middleSize / 2, cy - middleSize / 2, middleSize, middleSize, 'F');
  // Inner black square
  doc.setFillColor(0, 0, 0);
  doc.rect(cx - innerSize / 2, cy - innerSize / 2, innerSize, innerSize, 'F');
}

/**
 * Generate and download a printable A4 OMR Answer Sheet PDF matching the current exam config.
 * @param {object} exam - Normalized exam config
 */
export function generateAnswerSheetPdf(exam) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    throw new Error('Library jsPDF belum siap. Muat ulang halaman dan coba lagi.');
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const layout = computeSheetLayout(exam.questionCount, exam.optionCount);

  // White background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, A4_WIDTH_MM, A4_HEIGHT_MM, 'F');

  // 1. Draw the 4 corner registration markers
  Object.values(MARKER_CENTERS_MM).forEach(({ x, y }) => {
    drawCornerMarker(doc, x, y);
  });

  // 2. Header Area (between top-left and top-right markers: x=24..186)
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('LEMBAR JAWABAN KOMPUTER (LJK)', A4_WIDTH_MM / 2, 15, { align: 'center' });

  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  const subtitle = `${exam.examName || 'Ujian'} — ${exam.subject || 'Mata Pelajaran'}`;
  doc.text(subtitle.slice(0, 68), A4_WIDTH_MM / 2, 21.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(71, 85, 105);
  const metaParts = [
    exam.teacherName ? `Guru: ${exam.teacherName}` : null,
    exam.className ? `Kelas: ${exam.className}` : null,
    `Soal: ${layout.questionCount}`,
    `Opsi: ${layout.optionLabels[0]}–${layout.optionLabels[layout.optionLabels.length - 1]}`
  ].filter(Boolean);
  doc.text(metaParts.join('  |  ').slice(0, 90), A4_WIDTH_MM / 2, 26.5, { align: 'center' });

  // Student info box
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.roundedRect(24, 30, 162, 18, 2, 2, 'S');

  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('Nama Siswa :', 28, 36.5);
  doc.line(51, 37, 128, 37);

  doc.text('Kelas :', 133, 36.5);
  doc.line(146, 37, 182, 37);

  doc.text('No. Absen  :', 28, 44);
  doc.line(51, 44.5, 92, 44.5);

  doc.text('Tanggal :', 98, 44);
  doc.line(114, 44.5, 182, 44.5);

  // Divider line
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(14, 52, 196, 52);

  // 3. Draw Column Headers and Bubbles
  for (const col of layout.columnMeta) {
    // Column header bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(col.xMm, col.yMm, col.widthMm, col.headerHeightMm, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(layout.cols === 4 ? 7.5 : 8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('No', col.xMm + 3.2, col.yMm + 5.3);

    for (const oh of col.optionHeaders) {
      doc.text(oh.label, oh.xMm, col.yMm + 5.3, { align: 'center' });
    }

    // Outer border for the column rows
    const bodyHeight = col.rowCount * col.rowHeightMm;
    doc.setDrawColor(203, 213, 225);
    doc.rect(col.xMm, col.yMm + col.headerHeightMm, col.widthMm, bodyHeight, 'S');
  }

  // Draw Question Rows & Bubbles
  for (const q of layout.questions) {
    const colMeta = layout.columnMeta[q.col];
    const rowTop = colMeta.yMm + colMeta.headerHeightMm + q.row * colMeta.rowHeightMm;

    // Subtle alternating row shading
    if (q.row % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(colMeta.xMm + 0.15, rowTop + 0.1, colMeta.widthMm - 0.3, colMeta.rowHeightMm - 0.2, 'F');
    }

    // Question number
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(layout.cols === 4 ? 7.8 : 9);
    doc.setTextColor(30, 41, 59);
    doc.text(String(q.number).padStart(2, '0') + '.', q.numberXMm, q.centerYMm + 1.0);

    // Bubbles
    for (const opt of q.options) {
      doc.setDrawColor(51, 65, 85);
      doc.setFillColor(255, 255, 255);
      doc.setLineWidth(0.35);
      doc.circle(opt.xMm, opt.yMm, opt.rMm, 'FD');

      // Light-gray option letter inside bubble (low contrast so OpenCV ignores it)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(layout.cols === 4 ? 5.8 : 6.8);
      doc.setTextColor(175, 185, 198);
      doc.text(opt.label, opt.xMm, opt.yMm + (layout.cols === 4 ? 0.75 : 0.9), { align: 'center' });
    }
  }

  // 4. Bottom Instructions (between bottom-left and bottom-right markers: x=24..186)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'PETUNJUK: Hitamkan lingkaran jawaban dengan penuh menggunakan pensil 2B/pulpen hitam. Jangan dicoret atau dilipat.',
    A4_WIDTH_MM / 2,
    280.5,
    { align: 'center' }
  );
  doc.text(
    'Saat memfoto: pastikan lembar rata, cahaya merata, dan KEEMPAT KOTAK PENANDA DI SUDUT terlihat utuh.',
    A4_WIDTH_MM / 2,
    285.2,
    { align: 'center' }
  );

  const safeName = (exam.examName || 'template_ljk')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  doc.save(`LJK_${safeName}_${layout.questionCount}soal.pdf`);
}
