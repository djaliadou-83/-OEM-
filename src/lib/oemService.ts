import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ActivityLog,
  AnswerKeyEntry,
  BrandingSettings,
  ContactMessage,
  Exam,
  ExamAnswerKey,
  ExamLock,
  PlatformSettings,
  PlatformSummary,
  School,
  SchoolClass,
  SchoolType,
  StudentAnswerValue,
  Subject,
  Submission,
  TrafficDeviceType,
  TrafficEvent,
  TrafficEventType,
  UserProfile,
  UserStatus,
} from '../types/oem';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { buildIdentityKey, generateSessionToken, generateTrackingCode } from './utils';

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

// ---------------------------------------------------------------------------
// Activity Logging
// ---------------------------------------------------------------------------
export async function logActivity(
  actorId: string,
  actorName: string,
  action: string,
  details: string
): Promise<void> {
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      actorId,
      actorName: actorName.slice(0, 120) || 'Utilisateur',
      action: action.slice(0, 120),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function fetchActivityLogs(max = 80): Promise<ActivityLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'activityLogs'), limit(max)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }
}

// ---------------------------------------------------------------------------
// Traffic & Real-Time Platform Summary
// ---------------------------------------------------------------------------
export function getOrCreateTrafficSessionId(): string {
  try {
    const existing = sessionStorage.getItem('oem_traffic_sid');
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('oem_traffic_sid', created);
    return created;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

export function detectDeviceType(): TrafficDeviceType {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export async function incrementPlatformSummary(
  kind: 'visit' | 'teacher_signup' | 'exam_start' | 'exam_submit'
): Promise<void> {
  const summaryRef = doc(db, 'stats', 'summary');
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(summaryRef);
      if (!snap.exists()) {
        tx.set(summaryRef, {
          totalUsers: kind === 'teacher_signup' ? 1 : 0,
          totalTeachers: kind === 'teacher_signup' ? 1 : 0,
          totalVisits: kind === 'visit' ? 1 : 0,
          totalExamStarts: 0,
          totalSubmissions: 0,
          updatedAt: serverTimestamp(),
        });
        return;
      }
      const cur = snap.data() as PlatformSummary;
      tx.update(summaryRef, {
        totalUsers: (cur.totalUsers || 0) + (kind === 'teacher_signup' ? 1 : 0),
        totalTeachers: (cur.totalTeachers || 0) + (kind === 'teacher_signup' ? 1 : 0),
        totalVisits: (cur.totalVisits || 0) + (kind === 'visit' ? 1 : 0),
        totalExamStarts: (cur.totalExamStarts || 0) + (kind === 'exam_start' ? 1 : 0),
        totalSubmissions: (cur.totalSubmissions || 0) + (kind === 'exam_submit' ? 1 : 0),
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-blocking telemetry counter update
  }
}

export async function syncPlatformSummaryExactAdmin(
  counts: {
    totalUsers: number;
    totalTeachers: number;
    totalExamStarts: number;
    totalSubmissions: number;
  },
  devCodeHash?: string | null
): Promise<void> {
  const summaryRef = doc(db, 'stats', 'summary');
  try {
    const snap = await getDoc(summaryRef);
    const current = snap.exists() ? (snap.data() as PlatformSummary) : null;
    const nextPayload = {
      totalUsers: Math.max(counts.totalUsers, 0),
      totalTeachers: Math.max(counts.totalTeachers, 0),
      totalVisits: Math.max(current?.totalVisits || 0, 0),
      totalExamStarts: Math.max(counts.totalExamStarts, current?.totalExamStarts || 0),
      totalSubmissions: Math.max(counts.totalSubmissions, current?.totalSubmissions || 0),
      updatedAt: serverTimestamp(),
    };
    const unchanged =
      current &&
      current.totalUsers === nextPayload.totalUsers &&
      current.totalTeachers === nextPayload.totalTeachers &&
      current.totalExamStarts === nextPayload.totalExamStarts &&
      current.totalSubmissions === nextPayload.totalSubmissions;
    if (unchanged) return;

    const batch = writeBatch(db);
    attachDevProof(batch, devCodeHash);
    batch.set(summaryRef, nextPayload);
    await batch.commit();
  } catch {
    // Non-blocking sync
  }
}

export async function recordTrafficEvent(params: {
  eventType: TrafficEventType;
  page: string;
  actorRole: 'visitor' | 'student' | 'teacher' | 'admin';
  actorLabel: string;
  details?: string;
  countSessionVisit?: boolean;
}): Promise<void> {
  const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sessionId = getOrCreateTrafficSessionId();
  const deviceType = detectDeviceType();
  try {
    await setDoc(doc(db, 'trafficEvents', id), {
      eventType: params.eventType,
      page: params.page.slice(0, 60) || 'home',
      actorRole: params.actorRole,
      actorLabel: params.actorLabel.slice(0, 120) || 'Visiteur',
      deviceType,
      sessionId,
      details: (params.details || '').slice(0, 300),
      createdAt: serverTimestamp(),
    });
    if (params.countSessionVisit) {
      await incrementPlatformSummary('visit');
    }
  } catch {
    // Non-blocking traffic event
  }
}

// ---------------------------------------------------------------------------
// Users & Admins
// ---------------------------------------------------------------------------
export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  isBootstrappedAdmin: boolean;
}): Promise<{ profile: UserProfile; isAdmin: boolean; isNewProfile: boolean }> {
  const userRef = doc(db, 'users', params.uid);
  const adminRef = doc(db, 'admins', params.uid);
  try {
    const [userSnap, adminSnap] = await Promise.all([getDoc(userRef), getDoc(adminRef)]);
    const isAdmin = params.isBootstrappedAdmin || adminSnap.exists();

    if (userSnap.exists()) {
      return { profile: userSnap.data() as UserProfile, isAdmin, isNewProfile: false };
    }

    const newProfile = {
      uid: params.uid,
      displayName: params.displayName.slice(0, 120) || 'Enseignant',
      email: params.email.slice(0, 160),
      phone: (params.phone || '').trim().slice(0, 30),
      role: 'teacher' as const,
      status: 'active' as const,
      schoolName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, newProfile);
    const createdSnap = await getDoc(userRef);
    return { profile: createdSnap.data() as UserProfile, isAdmin, isNewProfile: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserStatusAdmin(
  user: UserProfile,
  status: UserStatus,
  actorId: string,
  actorName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone || '',
      role: user.role,
      status,
      schoolName: user.schoolName || '',
      createdAt: user.createdAt,
      updatedAt: serverTimestamp(),
    });
    await logActivity(actorId, actorName, 'Statut utilisateur', `${user.email} -> ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function fetchAllAdmins(): Promise<string[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(100)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function toggleAdminRole(
  targetUser: UserProfile,
  makeAdmin: boolean,
  actorId: string,
  actorName: string
): Promise<void> {
  try {
    if (makeAdmin) {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        grantedBy: actorId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', targetUser.uid));
    }
    await logActivity(
      actorId,
      actorName,
      makeAdmin ? 'Promotion administrateur' : 'Révocation administrateur',
      targetUser.email
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUser.uid}`);
  }
}

// ---------------------------------------------------------------------------
// Catalogs: Schools, Classes, Subjects
// ---------------------------------------------------------------------------
export async function fetchActiveSchools(): Promise<School[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'schools'), where('active', '==', true), limit(150))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<School, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schools');
  }
}

export async function fetchAllSchoolsAdmin(): Promise<School[]> {
  try {
    const snap = await getDocs(query(collection(db, 'schools'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<School, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schools');
  }
}

function attachDevProof(batch: ReturnType<typeof writeBatch>, devCodeHash?: string | null) {
  if (devCodeHash) {
    batch.set(doc(db, 'adminSessions', 'active'), {
      codeHash: devCodeHash,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function saveSchool(
  data: { id?: string; name: string; city: string; type: SchoolType; active: boolean },
  actorId: string,
  actorName: string,
  existingCreatedAt?: Timestamp,
  existingCreatedBy?: string,
  devCodeHash?: string | null
): Promise<void> {
  const id = data.id || `sch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const effectiveActor = devCodeHash ? 'dev_admin' : actorId;
  try {
    const batch = writeBatch(db);
    attachDevProof(batch, devCodeHash);
    if (data.id && existingCreatedAt && existingCreatedBy) {
      batch.update(doc(db, 'schools', id), {
        name: data.name.trim(),
        city: data.city.trim(),
        type: data.type,
        active: data.active,
        createdBy: existingCreatedBy,
        createdAt: existingCreatedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'schools', id), {
        name: data.name.trim(),
        city: data.city.trim(),
        type: data.type,
        active: data.active,
        createdBy: effectiveActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logActivity(effectiveActor, actorName, 'Gestion établissement', `${data.name} (${data.city})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schools/${id}`);
  }
}

export async function fetchActiveClasses(): Promise<SchoolClass[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'classes'), where('active', '==', true), limit(150))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolClass, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classes');
  }
}

export async function fetchAllClassesAdmin(): Promise<SchoolClass[]> {
  try {
    const snap = await getDocs(query(collection(db, 'classes'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolClass, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'classes');
  }
}

export async function saveSchoolClass(
  data: { id?: string; name: string; level: string; active: boolean },
  actorId: string,
  actorName: string,
  existingCreatedAt?: Timestamp,
  existingCreatedBy?: string,
  devCodeHash?: string | null
): Promise<void> {
  const id = data.id || `cls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const effectiveActor = devCodeHash ? 'dev_admin' : actorId;
  try {
    const batch = writeBatch(db);
    attachDevProof(batch, devCodeHash);
    if (data.id && existingCreatedAt && existingCreatedBy) {
      batch.update(doc(db, 'classes', id), {
        name: data.name.trim(),
        level: data.level.trim(),
        active: data.active,
        createdBy: existingCreatedBy,
        createdAt: existingCreatedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'classes', id), {
        name: data.name.trim(),
        level: data.level.trim(),
        active: data.active,
        createdBy: effectiveActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logActivity(effectiveActor, actorName, 'Gestion classe', `${data.name} (${data.level})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `classes/${id}`);
  }
}

export async function fetchActiveSubjects(): Promise<Subject[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'subjects'), where('active', '==', true), limit(150))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subjects');
  }
}

export async function fetchAllSubjectsAdmin(): Promise<Subject[]> {
  try {
    const snap = await getDocs(query(collection(db, 'subjects'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subjects');
  }
}

export async function saveSubject(
  data: { id?: string; name: string; code: string; active: boolean },
  actorId: string,
  actorName: string,
  existingCreatedAt?: Timestamp,
  existingCreatedBy?: string,
  devCodeHash?: string | null
): Promise<void> {
  const id = data.id || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const effectiveActor = devCodeHash ? 'dev_admin' : actorId;
  try {
    const batch = writeBatch(db);
    attachDevProof(batch, devCodeHash);
    if (data.id && existingCreatedAt && existingCreatedBy) {
      batch.update(doc(db, 'subjects', id), {
        name: data.name.trim(),
        code: data.code.trim().toUpperCase(),
        active: data.active,
        createdBy: existingCreatedBy,
        createdAt: existingCreatedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'subjects', id), {
        name: data.name.trim(),
        code: data.code.trim().toUpperCase(),
        active: data.active,
        createdBy: effectiveActor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logActivity(effectiveActor, actorName, 'Gestion matière', `${data.name} (${data.code})`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subjects/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Settings: Branding & Platform
// ---------------------------------------------------------------------------
export const DEFAULT_BRANDING: BrandingSettings = {
  platformName: 'OEM — Objectif Examens Mali',
  tagline: "L’évaluation scolaire numérique au service du Mali",
  logoLight: '',
  logoDark: '',
  favicon: '',
  mobileLogo: '',
  updatedBy: '',
};

export async function fetchBrandingSettings(): Promise<BrandingSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'branding'));
    if (!snap.exists()) return DEFAULT_BRANDING;
    return { ...DEFAULT_BRANDING, ...(snap.data() as BrandingSettings) };
  } catch {
    return DEFAULT_BRANDING;
  }
}

export async function saveBrandingSettings(
  settings: Omit<BrandingSettings, 'updatedBy' | 'updatedAt'>,
  actorId: string,
  actorName: string,
  devCodeHash?: string | null
): Promise<void> {
  const effectiveActor = devCodeHash ? 'dev_admin' : actorId;
  try {
    const batch = writeBatch(db);
    attachDevProof(batch, devCodeHash);
    batch.set(doc(db, 'settings', 'branding'), {
      platformName: settings.platformName.trim() || DEFAULT_BRANDING.platformName,
      tagline: settings.tagline.trim(),
      logoLight: settings.logoLight,
      logoDark: settings.logoDark,
      favicon: settings.favicon,
      mobileLogo: settings.mobileLogo,
      updatedBy: effectiveActor,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(effectiveActor, actorName, 'Identité visuelle', 'Logos et favicon mis à jour');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/branding');
  }
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  allowTeacherRegistration: true,
  defaultAutoSaveSeconds: 10,
  supportContact: 'support@oem-mali.org',
  updatedBy: '',
};

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    return { ...DEFAULT_PLATFORM_SETTINGS, ...(snap.data() as PlatformSettings) };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}

export async function savePlatformSettings(
  settings: Omit<PlatformSettings, 'updatedBy' | 'updatedAt'>,
  actorId: string,
  actorName: string,
  devCodeHash?: string | null
): Promise<void> {
  const effectiveActor = devCodeHash ? 'dev_admin' : actorId;
  try {
    const batch = writeBatch(db);
    attachDevProof(batch, devCodeHash);
    batch.set(doc(db, 'settings', 'platform'), {
      allowTeacherRegistration: settings.allowTeacherRegistration,
      defaultAutoSaveSeconds: Math.min(120, Math.max(5, Number(settings.defaultAutoSaveSeconds) || 10)),
      supportContact: settings.supportContact.trim(),
      updatedBy: effectiveActor,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(effectiveActor, actorName, 'Paramètres plateforme', 'Configuration enregistrée');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/platform');
  }
}

// Initial bootstrap SHA-256 digest for "OEM-DEV-2026" (modifiable in Admin Console)
export const DEFAULT_ADMIN_CODE_HASH =
  '468f41c18a9bf209515ccd4bbfbeb6b04f08cea09b8e1fcd3b14352d4ff0d8ac';

export async function verifyDevAdminCodeOnly(
  codeHash: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await setDoc(doc(db, 'adminSessions', 'active'), {
      codeHash,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch {
    return { ok: false, error: 'Code unique invalide.' };
  }
}

export async function updateAdminGateCodeHash(
  newCodeHash: string,
  actorId: string,
  actorName: string,
  currentDevCodeHash?: string | null
): Promise<void> {
  const effectiveActor = currentDevCodeHash ? 'dev_admin' : actorId;
  try {
    const batch = writeBatch(db);
    attachDevProof(batch, currentDevCodeHash);
    batch.set(doc(db, 'settings', 'adminGate'), {
      codeHash: newCodeHash,
      updatedBy: effectiveActor,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(effectiveActor, actorName, 'Sécurité admin', 'Code unique développeur mis à jour');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/adminGate');
  }
}

// ---------------------------------------------------------------------------
// Exams & Private Answer Keys
// ---------------------------------------------------------------------------
export async function fetchPublishedExams(): Promise<Exam[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'exams'), where('status', '==', 'published'), limit(50))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

export async function fetchExamByCode(rawCode: string): Promise<Exam | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_\-]{4,16}$/.test(code)) return null;
  try {
    const snap = await getDoc(doc(db, 'exams', code));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Exam, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `exams/${code}`);
  }
}

export async function fetchTeacherExams(teacherId: string): Promise<Exam[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'exams'), where('teacherId', '==', teacherId), limit(100))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

export async function fetchAllExamsAdmin(): Promise<Exam[]> {
  try {
    const snap = await getDocs(query(collection(db, 'exams'), limit(150)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
      .sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'exams');
  }
}

export async function fetchExamAnswerKey(examId: string): Promise<ExamAnswerKey | null> {
  try {
    const snap = await getDoc(doc(db, 'exams', examId, 'private', 'answerKey'));
    if (!snap.exists()) return null;
    return snap.data() as ExamAnswerKey;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `exams/${examId}/private/answerKey`);
  }
}

export async function saveExamWithAnswerKey(params: {
  exam: Omit<Exam, 'id' | 'createdAt' | 'updatedAt'>;
  answers: Record<string, AnswerKeyEntry>;
  isNew: boolean;
  existingCreatedAt?: Timestamp;
  actorId: string;
  actorName: string;
}): Promise<void> {
  const { exam, answers, isNew, existingCreatedAt, actorId, actorName } = params;
  const code = exam.code.trim().toUpperCase();
  const examRef = doc(db, 'exams', code);
  const keyRef = doc(db, 'exams', code, 'private', 'answerKey');

  const cleanedQuestions = stripUndefined(exam.questions);
  const cleanedAnswers = stripUndefined(answers);

  try {
    const batch = writeBatch(db);
    if (isNew || !existingCreatedAt) {
      batch.set(examRef, {
        ...exam,
        code,
        questions: cleanedQuestions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(examRef, {
        ...exam,
        code,
        questions: cleanedQuestions,
        createdAt: existingCreatedAt,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(keyRef, {
      examId: code,
      teacherId: exam.teacherId,
      answers: cleanedAnswers,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    await logActivity(
      actorId,
      actorName,
      isNew ? 'Création examen' : 'Mise à jour examen',
      `${exam.title} (${code})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exams/${code}`);
  }
}

export async function deleteExam(examId: string, actorId: string, actorName: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'exams', examId, 'private', 'answerKey'));
    batch.delete(doc(db, 'exams', examId));
    await batch.commit();
    await logActivity(actorId, actorName, 'Suppression examen', examId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${examId}`);
  }
}

// ---------------------------------------------------------------------------
// Student Participation, Locks & Submissions
// ---------------------------------------------------------------------------
export async function fetchSubmissionByTrackingCode(
  rawTrackingCode: string
): Promise<Submission | null> {
  const code = rawTrackingCode.trim().toUpperCase();
  if (!/^OEM-[A-Z0-9]{6,20}$/.test(code)) return null;
  try {
    const snap = await getDoc(doc(db, 'submissions', code));
    if (!snap.exists()) return null;
    const sub = { id: snap.id, ...(snap.data() as Omit<Submission, 'id'>) };
    try {
      const seenKey = `oem_copy_evt_${code}`;
      if (!sessionStorage.getItem(seenKey)) {
        sessionStorage.setItem(seenKey, '1');
        void recordTrafficEvent({
          eventType: 'copy_lookup',
          page: 'copy',
          actorRole: 'student',
          actorLabel: `${sub.studentFirstName} ${sub.studentLastName}`.trim(),
          details: `Consultation copie ${code} (${sub.examTitle})`,
        });
      }
    } catch {
      // Ignore storage errors
    }
    return sub;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `submissions/${code}`);
  }
}

export async function startOrResumeStudentExam(params: {
  exam: Exam;
  firstName: string;
  lastName: string;
  className: string;
  schoolName: string;
  localTrackingCode?: string;
  localSessionToken?: string;
}): Promise<
  | { outcome: 'started'; submission: Submission; sessionToken: string }
  | { outcome: 'resumed'; submission: Submission }
  | { outcome: 'locked'; trackingCodePrefix: string; identityKey: string }
> {
  const {
    exam,
    firstName,
    lastName,
    className,
    schoolName,
    localTrackingCode,
    localSessionToken,
  } = params;
  const identityKey = buildIdentityKey(lastName, firstName, className, schoolName);
  const lockId = `${exam.code}__${identityKey}`;
  const lockRef = doc(db, 'examLocks', lockId);

  try {
    const lockSnap = await getDoc(lockRef);
    if (lockSnap.exists()) {
      const lockData = lockSnap.data() as ExamLock;
      if (localTrackingCode && localSessionToken) {
        const subSnap = await getDoc(doc(db, 'submissions', localTrackingCode));
        if (subSnap.exists()) {
          const subData = subSnap.data() as Omit<Submission, 'id'>;
          if (
            subData.examId === exam.code &&
            subData.identityKey === identityKey &&
            subData.sessionToken === localSessionToken
          ) {
            return {
              outcome: 'resumed',
              submission: { id: subSnap.id, ...subData },
            };
          }
        }
      }
      return {
        outcome: 'locked',
        trackingCodePrefix: lockData.trackingCodePrefix || 'OEM-***',
        identityKey,
      };
    }

    const trackingCode = generateTrackingCode();
    const sessionToken = generateSessionToken();
    const subRef = doc(db, 'submissions', trackingCode);

    const batch = writeBatch(db);
    batch.set(subRef, {
      trackingCode,
      examId: exam.code,
      examTitle: exam.title.slice(0, 200),
      teacherId: exam.teacherId,
      studentFirstName: firstName.trim().slice(0, 80),
      studentLastName: lastName.trim().slice(0, 80),
      studentClass: className.trim().slice(0, 80),
      studentSchool: schoolName.trim().slice(0, 150),
      identityKey,
      sessionToken,
      status: 'in_progress',
      answers: {},
      questionScores: {},
      questionComments: {},
      score: 0,
      maxScore: exam.totalPoints,
      teacherComment: '',
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      timeSpentSeconds: 0,
    });
    batch.set(lockRef, {
      examId: exam.code,
      trackingCodePrefix: trackingCode.slice(0, 7),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    void incrementPlatformSummary('exam_start');
    void recordTrafficEvent({
      eventType: 'exam_start',
      page: 'exam',
      actorRole: 'student',
      actorLabel: `${firstName.trim()} ${lastName.trim()}`.trim() || 'Élève',
      details: `Démarrage épreuve ${exam.code} · ${className.trim()} (${schoolName.trim()})`,
    });

    const createdSnap = await getDoc(subRef);
    return {
      outcome: 'started',
      submission: { id: createdSnap.id, ...(createdSnap.data() as Omit<Submission, 'id'>) },
      sessionToken,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `submissions/start/${exam.code}`);
  }
}

export async function syncStudentSubmission(params: {
  trackingCode: string;
  answers: Record<string, StudentAnswerValue>;
  timeSpentSeconds: number;
  submitNow: boolean;
}): Promise<Submission> {
  const { trackingCode, answers, timeSpentSeconds, submitNow } = params;
  const subRef = doc(db, 'submissions', trackingCode);
  try {
    const cleanedAnswers = stripUndefined(answers);
    const payload: Record<string, unknown> = {
      answers: cleanedAnswers,
      status: submitNow ? 'submitted' : 'in_progress',
      timeSpentSeconds: Math.max(0, Math.round(timeSpentSeconds)),
      updatedAt: serverTimestamp(),
    };
    if (submitNow) {
      payload.submittedAt = serverTimestamp();
    }
    await updateDoc(subRef, payload);
    const snap = await getDoc(subRef);
    const sub = { id: snap.id, ...(snap.data() as Omit<Submission, 'id'>) };
    if (submitNow) {
      void incrementPlatformSummary('exam_submit');
      void recordTrafficEvent({
        eventType: 'exam_submit',
        page: 'exam',
        actorRole: 'student',
        actorLabel: `${sub.studentFirstName} ${sub.studentLastName}`.trim(),
        details: `Copie remise (${sub.examId} · ${trackingCode})`,
      });
    }
    return sub;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `submissions/${trackingCode}`);
  }
}

export async function fetchSubmissionsForExam(
  examId: string,
  teacherId: string,
  isAdmin: boolean
): Promise<Submission[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'submissions'), where('examId', '==', examId), limit(250))
      : query(
          collection(db, 'submissions'),
          where('teacherId', '==', teacherId),
          where('examId', '==', examId),
          limit(250)
        );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }))
      .sort((a, b) => (b.startedAt?.toMillis() || 0) - (a.startedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'submissions');
  }
}

export async function fetchAllSubmissionsAdmin(): Promise<Submission[]> {
  try {
    const snap = await getDocs(query(collection(db, 'submissions'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Submission, 'id'>) }))
      .sort((a, b) => (b.startedAt?.toMillis() || 0) - (a.startedAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'submissions');
  }
}

export async function gradeSubmission(params: {
  trackingCode: string;
  questionScores: Record<string, number>;
  questionComments: Record<string, string>;
  score: number;
  teacherComment: string;
  status: 'submitted' | 'graded';
}): Promise<void> {
  const { trackingCode, questionScores, questionComments, score, teacherComment, status } = params;
  try {
    await updateDoc(doc(db, 'submissions', trackingCode), {
      status,
      questionScores: stripUndefined(questionScores),
      questionComments: stripUndefined(questionComments),
      score: Number(score.toFixed(2)),
      teacherComment: teacherComment.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `submissions/${trackingCode}`);
  }
}

export async function resetStudentLock(
  examId: string,
  submission: Submission
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'examLocks', `${examId}__${submission.identityKey}`));
    batch.delete(doc(db, 'submissions', submission.trackingCode));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `submissions/${submission.trackingCode}`);
  }
}

// ---------------------------------------------------------------------------
// Auto-grading Engine
// ---------------------------------------------------------------------------
export function computeAutoGrade(
  exam: Exam,
  submission: Submission,
  answerKey: ExamAnswerKey | null
): {
  questionScores: Record<string, number>;
  score: number;
  hasManualQuestions: boolean;
} {
  const questionScores: Record<string, number> = { ...(submission.questionScores || {}) };
  let hasManualQuestions = false;

  for (const q of exam.questions) {
    const studentAns = submission.answers?.[q.id];
    const expected = answerKey?.answers?.[q.id];

    if (q.type === 'long_text' || q.type === 'photo_upload') {
      hasManualQuestions = true;
      if (questionScores[q.id] === undefined) {
        questionScores[q.id] = 0;
      }
      continue;
    }

    if (!studentAns || !expected) {
      questionScores[q.id] = 0;
      continue;
    }

    if (q.type === 'single_choice') {
      const selected = studentAns.selectedIndices || [];
      const correct = expected.correctOptionIndices || [];
      const match = selected.length === 1 && correct.length === 1 && selected[0] === correct[0];
      questionScores[q.id] = match ? q.points : 0;
    } else if (q.type === 'multiple_choice') {
      const selected = [...(studentAns.selectedIndices || [])].sort();
      const correct = [...(expected.correctOptionIndices || [])].sort();
      const exactMatch =
        selected.length === correct.length && selected.every((v, i) => v === correct[i]);
      questionScores[q.id] = exactMatch ? q.points : 0;
    } else if (q.type === 'true_false') {
      const match =
        studentAns.booleanValue !== undefined &&
        expected.correctBoolean !== undefined &&
        studentAns.booleanValue === expected.correctBoolean;
      questionScores[q.id] = match ? q.points : 0;
    } else if (q.type === 'short_text') {
      const given = (studentAns.textValue || '').trim().toLowerCase();
      const acceptedList = (expected.acceptedText || '')
        .split('|')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const match = acceptedList.length > 0 && acceptedList.includes(given);
      questionScores[q.id] = match ? q.points : 0;
    }
  }

  const score = Object.values(questionScores).reduce((sum, val) => sum + (Number(val) || 0), 0);
  return { questionScores, score, hasManualQuestions };
}

// ---------------------------------------------------------------------------
// Contact & Admin Dashboard Counts
// ---------------------------------------------------------------------------
export async function submitContactMessage(params: {
  name: string;
  school: string;
  contact: string;
  message: string;
}): Promise<void> {
  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      name: params.name.trim().slice(0, 120),
      school: params.school.trim().slice(0, 150),
      contact: params.contact.trim().slice(0, 150),
      message: params.message.trim().slice(0, 1500),
      status: 'new',
      createdAt: serverTimestamp(),
    });
    void recordTrafficEvent({
      eventType: 'contact_submit',
      page: 'home',
      actorRole: 'visitor',
      actorLabel: params.name.trim(),
      details: params.school.trim() ? `Demande de contact · ${params.school.trim()}` : 'Demande de contact',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contactMessages/${id}`);
  }
}

export async function fetchContactMessagesAdmin(): Promise<ContactMessage[]> {
  try {
    const snap = await getDocs(query(collection(db, 'contactMessages'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ContactMessage, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contactMessages');
  }
}

export async function markContactMessageHandled(msg: ContactMessage): Promise<void> {
  try {
    await updateDoc(doc(db, 'contactMessages', msg.id), {
      name: msg.name,
      school: msg.school,
      contact: msg.contact,
      message: msg.message,
      status: 'handled',
      createdAt: msg.createdAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contactMessages/${msg.id}`);
  }
}

export async function fetchAdminDashboardMetrics(): Promise<{
  totalExams: number;
  totalSubmissions: number;
  totalSchools: number;
  totalTeachers: number;
}> {
  const [examsRes, subsRes, schoolsRes, usersRes] = await Promise.allSettled([
    getCountFromServer(collection(db, 'exams')),
    getCountFromServer(collection(db, 'submissions')),
    getCountFromServer(collection(db, 'schools')),
    getCountFromServer(collection(db, 'users')),
  ]);
  return {
    totalExams: examsRes.status === 'fulfilled' ? examsRes.value.data().count : 0,
    totalSubmissions: subsRes.status === 'fulfilled' ? subsRes.value.data().count : 0,
    totalSchools: schoolsRes.status === 'fulfilled' ? schoolsRes.value.data().count : 0,
    totalTeachers: usersRes.status === 'fulfilled' ? usersRes.value.data().count : 0,
  };
}

// ---------------------------------------------------------------------------
// Real-Time Admin Subscriptions (onSnapshot)
// ---------------------------------------------------------------------------
export function subscribePlatformSummary(
  onData: (summary: PlatformSummary | null) => void,
  onError?: (err: Error) => void
): () => void {
  const ref = doc(db, 'stats', 'summary');
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as PlatformSummary) : null);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeAllUsersAdmin(
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserProfile));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeAllAdmins(
  onData: (adminIds: string[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'admins'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.id));
    },
    (error) => {
      onError?.(error);
    }
  );
}

export function subscribeTrafficEventsAdmin(
  onData: (events: TrafficEvent[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'trafficEvents'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TrafficEvent, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'trafficEvents');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeActivityLogsAdmin(
  onData: (logs: ActivityLog[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLog, 'id'>) })));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'activityLogs');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeContactMessagesAdmin(
  onData: (msgs: ContactMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactMessage, 'id'>) })));
    },
    (error) => {
      onError?.(error);
    }
  );
}
