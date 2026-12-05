import { AnswerKeyEntry, ExamQuestion } from '../types/oem';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateExamCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => CODE_CHARS[b % CODE_CHARS.length])
    .join('');
}

export function generateTrackingCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const code = Array.from(bytes)
    .map((b) => CODE_CHARS[b % CODE_CHARS.length])
    .join('');
  return `OEM-${code}`;
}

export function generateSessionToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizeTextKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildIdentityKey(
  lastName: string,
  firstName: string,
  className: string,
  schoolName: string
): string {
  const raw = `${normalizeTextKey(lastName)}_${normalizeTextKey(firstName)}_${normalizeTextKey(className)}_${normalizeTextKey(schoolName)}`;
  let hash = 5381;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 33) ^ raw.charCodeAt(i);
  }
  const suffix = (hash >>> 0).toString(36);
  const prefix = raw.slice(0, 56).replace(/_+$/g, '') || 'eleve';
  return `${prefix}_${suffix}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFrenchDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function sanitizeSafeImageSrc(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export async function compressImageToDataUrl(
  file: File,
  options: { maxWidth?: number; maxHeight?: number; maxBytes?: number; preserveTransparency?: boolean } = {}
): Promise<string> {
  const {
    maxWidth = 1000,
    maxHeight = 1000,
    maxBytes = 160000,
    preserveTransparency = false,
  } = options;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Impossible de lire le fichier image."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Format d'image invalide."));
    image.src = dataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  const ratio = Math.min(1, maxWidth / width, maxHeight / height);
  width = Math.max(1, Math.round(width * ratio));
  height = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  if (!preserveTransparency) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);

  if (preserveTransparency) {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= maxBytes) return pngUrl;
  }

  let quality = 0.85;
  let output = canvas.toDataURL('image/jpeg', quality);
  while (output.length > maxBytes && quality > 0.35) {
    quality -= 0.1;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  if (output.length > maxBytes) {
    const scaleDown = Math.sqrt(maxBytes / output.length) * 0.9;
    canvas.width = Math.max(64, Math.round(width * scaleDown));
    canvas.height = Math.max(64, Math.round(height * scaleDown));
    if (!preserveTransparency) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    output = canvas.toDataURL(preserveTransparency ? 'image/png' : 'image/jpeg', 0.72);
  }

  return output;
}

export function parseWordQuestions(rawText: string): {
  questions: ExamQuestion[];
  answerKey: Record<string, AnswerKeyEntry>;
} {
  const blocks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: ExamQuestion[] = [];
  const answerKey: Record<string, AnswerKeyEntry> = {};

  blocks.forEach((block, index) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const firstLine = lines[0].replace(/^(\d+[\.\)]\s*|Q\d+\s*[:\.\-]\s*)/i, '').trim();
    const id = `q_${Date.now()}_${index}`;

    const optionLines = lines.slice(1).filter((line) => /^(\*?[A-Ha-h][\.\)]\s+|\*?[-\u2022]\s+)/.test(line));

    if (optionLines.length >= 2) {
      const options: string[] = [];
      const correctIndices: number[] = [];

      optionLines.forEach((optLine, optIdx) => {
        const isMarkedCorrect = optLine.startsWith('*') || /\(correcte?\)|\[x\]/i.test(optLine);
        const cleaned = optLine
          .replace(/^\*/, '')
          .replace(/^[A-Ha-h][\.\)]\s+/, '')
          .replace(/^[-\u2022]\s+/, '')
          .replace(/\s*\(correcte?\)\s*$/i, '')
          .replace(/\s*\[x\]\s*$/i, '')
          .trim();
        options.push(cleaned);
        if (isMarkedCorrect) {
          correctIndices.push(optIdx);
        }
      });

      const isMulti = correctIndices.length > 1;
      questions.push({
        id,
        order: index + 1,
        type: isMulti ? 'multiple_choice' : 'single_choice',
        prompt: firstLine,
        points: 2,
        options,
      });
      answerKey[id] = {
        correctOptionIndices: correctIndices.length > 0 ? correctIndices : [0],
      };
      return;
    }

    if (/^(vrai\s*\/\s*faux|v\/f)/i.test(lines[1] || '') || /\b(vrai ou faux)\b/i.test(firstLine)) {
      const answerLine = lines.find((l) => /^r[ée]ponse\s*:/i.test(l));
      const isTrue = answerLine ? !/faux/i.test(answerLine) : true;
      questions.push({
        id,
        order: index + 1,
        type: 'true_false',
        prompt: firstLine,
        points: 1,
        options: ['Vrai', 'Faux'],
      });
      answerKey[id] = { correctBoolean: isTrue };
      return;
    }

    const shortAnsLine = lines.find((l) => /^r[ée]ponse\s*:/i.test(l));
    if (shortAnsLine) {
      const accepted = shortAnsLine.replace(/^r[ée]ponse\s*:\s*/i, '').trim();
      questions.push({
        id,
        order: index + 1,
        type: 'short_text',
        prompt: firstLine,
        points: 2,
        options: [],
      });
      answerKey[id] = { acceptedText: accepted };
      return;
    }

    questions.push({
      id,
      order: index + 1,
      type: 'long_text',
      prompt: lines.join('\n').replace(/^(\d+[\.\)]\s*|Q\d+\s*[:\.\-]\s*)/i, ''),
      points: 4,
      options: [],
    });
    answerKey[id] = {};
  });

  return { questions, answerKey };
}
