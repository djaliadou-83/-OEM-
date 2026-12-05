import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BrandingSettings, Exam, Submission } from '../types/oem';
import { formatDuration, formatFrenchDate, sanitizeSafeImageSrc } from './utils';

const STATUS_LABELS: Record<string, string> = {
  in_progress: 'En cours',
  submitted: 'Remise (à corriger)',
  graded: 'Corrigée',
};

function sanitizeSpreadsheetCell(value: string): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function exportResultsToExcel(exam: Exam, submissions: Submission[]): void {
  const headerRow: Row = [
    { value: 'Code de suivi', fontWeight: 'bold' },
    { value: 'Nom', fontWeight: 'bold' },
    { value: 'Prénom', fontWeight: 'bold' },
    { value: 'Classe', fontWeight: 'bold' },
    { value: 'Établissement', fontWeight: 'bold' },
    { value: 'Note', fontWeight: 'bold' },
    { value: 'Barème', fontWeight: 'bold' },
    { value: 'Statut', fontWeight: 'bold' },
    { value: 'Heure de participation', fontWeight: 'bold' },
    { value: 'Heure de remise', fontWeight: 'bold' },
    { value: 'Temps passé', fontWeight: 'bold' },
    { value: 'Commentaire', fontWeight: 'bold' },
  ];

  const dataRows: Row[] = submissions.map((s) => [
    sanitizeSpreadsheetCell(s.trackingCode),
    sanitizeSpreadsheetCell(s.studentLastName),
    sanitizeSpreadsheetCell(s.studentFirstName),
    sanitizeSpreadsheetCell(s.studentClass),
    sanitizeSpreadsheetCell(s.studentSchool),
    Number(s.score) || 0,
    Number(s.maxScore) || 0,
    sanitizeSpreadsheetCell(STATUS_LABELS[s.status] || s.status),
    sanitizeSpreadsheetCell(formatFrenchDate(s.startedAt?.toDate())),
    sanitizeSpreadsheetCell(formatFrenchDate(s.submittedAt?.toDate())),
    sanitizeSpreadsheetCell(formatDuration(s.timeSpentSeconds)),
    sanitizeSpreadsheetCell(s.teacherComment || ''),
  ]);

  const safeCode = exam.code.replace(/[^A-Z0-9_\-]/gi, '');
  void writeXlsxFile([headerRow, ...dataRows], { sheet: 'Résultats' }).toFile(
    `OEM_Resultats_${safeCode}.xlsx`
  );
}

function addLogoToPdf(doc: jsPDF, branding?: BrandingSettings | null): number {
  const logo = sanitizeSafeImageSrc(branding?.logoLight);
  if (logo && logo.startsWith('data:image/')) {
    try {
      const format = logo.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logo, format, 14, 10, 22, 22);
      return 42;
    } catch {
      return 14;
    }
  }
  return 14;
}

export function exportResultsToPdf(
  exam: Exam,
  submissions: Submission[],
  branding?: BrandingSettings | null
): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const textX = addLogoToPdf(doc, branding);

  doc.setFontSize(16);
  doc.setTextColor(59, 7, 100);
  doc.text(branding?.platformName || 'OEM — Objectif Examens Mali', textX, 18);

  doc.setFontSize(12);
  doc.setTextColor(30, 30, 30);
  doc.text(`${exam.title} (${exam.code})`, textX, 25);

  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Matière : ${exam.subject} · Classe : ${exam.className} · Coefficient : ${exam.coefficient} · Barème : ${exam.totalPoints} pts`,
    textX,
    31
  );

  const graded = submissions.filter((s) => s.status === 'graded');
  const avg =
    graded.length > 0
      ? (graded.reduce((acc, s) => acc + s.score, 0) / graded.length).toFixed(2)
      : '—';

  doc.text(
    `Copies reçues : ${submissions.length} · Copies corrigées : ${graded.length} · Moyenne : ${avg} / ${exam.totalPoints}`,
    14,
    40
  );

  autoTable(doc, {
    startY: 45,
    head: [
      [
        'Nom & Prénom',
        'Classe',
        'Établissement',
        'Note',
        'Participation',
        'Remise',
        'Temps',
        'Statut',
      ],
    ],
    body: submissions.map((s) => [
      `${s.studentLastName} ${s.studentFirstName}`,
      s.studentClass,
      s.studentSchool,
      s.status === 'graded' ? `${s.score} / ${s.maxScore}` : '—',
      formatFrenchDate(s.startedAt?.toDate()),
      formatFrenchDate(s.submittedAt?.toDate()),
      formatDuration(s.timeSpentSeconds),
      STATUS_LABELS[s.status] || s.status,
    ]),
    headStyles: { fillColor: [76, 29, 149] },
    styles: { fontSize: 8 },
  });

  const safeCode = exam.code.replace(/[^A-Z0-9_\-]/gi, '');
  doc.save(`OEM_Resultats_${safeCode}.pdf`);
}

export function exportStudentCopyToPdf(
  exam: Exam,
  submission: Submission,
  branding?: BrandingSettings | null
): void {
  const doc = new jsPDF();
  const textX = addLogoToPdf(doc, branding);

  doc.setFontSize(15);
  doc.setTextColor(59, 7, 100);
  doc.text(branding?.platformName || 'OEM — Objectif Examens Mali', textX, 18);

  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.text(`Copie : ${exam.title} (${exam.code})`, textX, 25);

  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(`Code de suivi : ${submission.trackingCode}`, textX, 31);

  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text(
    `Élève : ${submission.studentLastName} ${submission.studentFirstName} · Classe : ${submission.studentClass}`,
    14,
    42
  );
  doc.text(`Établissement : ${submission.studentSchool}`, 14, 48);
  doc.text(
    `Note obtenue : ${submission.status === 'graded' && exam.resultsPublished ? `${submission.score} / ${submission.maxScore}` : 'En attente de publication'}`,
    14,
    54
  );

  if (submission.teacherComment && exam.resultsPublished) {
    doc.text(`Appréciation : ${submission.teacherComment}`, 14, 60, { maxWidth: 180 });
  }

  autoTable(doc, {
    startY: 70,
    head: [['N°', 'Question', 'Réponse de l’élève', 'Points', 'Commentaire']],
    body: exam.questions.map((q, idx) => {
      const ans = submission.answers[q.id];
      let answerText = '—';
      if (ans) {
        if (q.type === 'single_choice' || q.type === 'multiple_choice') {
          answerText = (ans.selectedIndices || []).map((i) => q.options[i] || '').join(', ') || '—';
        } else if (q.type === 'true_false') {
          answerText = ans.booleanValue === undefined ? '—' : ans.booleanValue ? 'Vrai' : 'Faux';
        } else if (q.type === 'photo_upload') {
          answerText = ans.photoDataUrl ? 'Photo jointe' : 'Aucune photo';
        } else {
          answerText = ans.textValue || '—';
        }
      }
      const qScore =
        exam.resultsPublished && submission.questionScores[q.id] !== undefined
          ? `${submission.questionScores[q.id]} / ${q.points}`
          : `— / ${q.points}`;
      return [
        String(idx + 1),
        q.prompt,
        answerText,
        qScore,
        exam.resultsPublished ? submission.questionComments[q.id] || '' : '',
      ];
    }),
    headStyles: { fillColor: [76, 29, 149] },
    styles: { fontSize: 8 },
  });

  const safeTracking = submission.trackingCode.replace(/[^A-Z0-9_\-]/gi, '');
  doc.save(`OEM_Copie_${safeTracking}.pdf`);
}
