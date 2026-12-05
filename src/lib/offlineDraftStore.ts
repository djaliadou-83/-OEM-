import { StudentAnswerValue } from '../types/oem';

export interface LocalExamSession {
  examId: string;
  trackingCode: string;
  sessionToken: string;
  identityKey: string;
  studentFirstName: string;
  studentLastName: string;
  studentClass: string;
  studentSchool: string;
}

export interface LocalExamDraft {
  trackingCode: string;
  examId: string;
  answers: Record<string, StudentAnswerValue>;
  timeSpentSeconds: number;
  updatedAtMs: number;
  pendingSync: boolean;
}

const SESSION_PREFIX = 'oem_session_v1_';
const DRAFT_PREFIX = 'oem_draft_v1_';
const DB_NAME = 'oem_offline_store';
const STORE_NAME = 'drafts';

function openIndexedDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'trackingCode' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function saveLocalSession(session: LocalExamSession): void {
  try {
    localStorage.setItem(`${SESSION_PREFIX}${session.examId}`, JSON.stringify(session));
  } catch {
    // Ignore quota errors on private browsing
  }
}

export function loadLocalSession(examId: string): LocalExamSession | null {
  try {
    const raw = localStorage.getItem(`${SESSION_PREFIX}${examId}`);
    if (!raw) return null;
    return JSON.parse(raw) as LocalExamSession;
  } catch {
    return null;
  }
}

export function clearLocalSession(examId: string): void {
  try {
    localStorage.removeItem(`${SESSION_PREFIX}${examId}`);
  } catch {
    // Ignore
  }
}

export async function saveLocalDraft(draft: LocalExamDraft): Promise<void> {
  try {
    localStorage.setItem(`${DRAFT_PREFIX}${draft.trackingCode}`, JSON.stringify(draft));
  } catch {
    // Fallback to IndexedDB only if localStorage quota is tight (e.g. photo upload)
  }

  const db = await openIndexedDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function loadLocalDraft(trackingCode: string): Promise<LocalExamDraft | null> {
  const db = await openIndexedDb();
  if (db) {
    try {
      const idbResult = await new Promise<LocalExamDraft | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(trackingCode);
        req.onsuccess = () => resolve((req.result as LocalExamDraft) || null);
        req.onerror = () => resolve(null);
      });
      if (idbResult) return idbResult;
    } catch {
      // Fallback to localStorage
    }
  }

  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${trackingCode}`);
    return raw ? (JSON.parse(raw) as LocalExamDraft) : null;
  } catch {
    return null;
  }
}

export async function clearLocalDraft(trackingCode: string): Promise<void> {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${trackingCode}`);
  } catch {
    // Ignore
  }
  const db = await openIndexedDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackingCode);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}
