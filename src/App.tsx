import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Lock } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuideView, PortalHome } from './components/PortalHome';
import { StudentCatPortal } from './components/StudentCatPortal';
import { TopNav, type AppView } from './components/TopNav';
import {
  ADMIN_PRIMARY_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { syncMissingGradeRecords } from './services/tkaService';
import type {
  AdminEmail,
  Exam,
  ExamKey,
  ExamSession,
  GradeRecord,
  School,
  Student,
  Submission,
} from './types';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isInvitedAdmin, setIsInvitedAdmin] = useState(false);
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [authError, setAuthError] = useState('');

  // Firestore synced collections
  const [schools, setSchools] = useState<School[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examKeys, setExamKeys] = useState<Record<string, ExamKey>>({});
  const [examSessions, setExamSessions] = useState<ExamSession[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [gradeRecords, setGradeRecords] = useState<Record<string, GradeRecord>>({});
  const [adminEmails, setAdminEmails] = useState<AdminEmail[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const [keysLoaded, setKeysLoaded] = useState(false);
  const [submissionsLoaded, setSubmissionsLoaded] = useState(false);
  const [gradesLoaded, setGradesLoaded] = useState(false);
  const syncingGradesRef = useRef(false);

  const isSuperAdmin = useMemo(() => {
    return Boolean(user && user.emailVerified && user.email === ADMIN_PRIMARY_EMAIL);
  }, [user]);

  const isAdmin = useMemo(() => {
    if (!user || !user.emailVerified) return false;
    return isSuperAdmin || isInvitedAdmin;
  }, [user, isSuperAdmin, isInvitedAdmin]);

  // Listen for Firebase Auth state & check email-based admin registry
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setIsInvitedAdmin(false);
      if (
        nextUser &&
        nextUser.emailVerified &&
        nextUser.email &&
        nextUser.email !== ADMIN_PRIMARY_EMAIL
      ) {
        try {
          const emailKey = nextUser.email.toLowerCase();
          const adminDoc = await getDoc(doc(db, 'adminEmails', emailKey));
          const data = adminDoc.data() as { isActive?: boolean } | undefined;
          setIsInvitedAdmin(adminDoc.exists() && data?.isActive === true);
        } catch {
          setIsInvitedAdmin(false);
        }
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Attach Firestore listeners after auth state resolves
  useEffect(() => {
    if (authLoading) return;

    setDataLoading(true);
    const unsubs: (() => void)[] = [];

    // 1. Schools listener (active schools readable for Pusmendik student login; all schools for Admin)
    const schoolsQuery = isAdmin
      ? collection(db, 'schools')
      : query(collection(db, 'schools'), where('isActive', '==', true));

    unsubs.push(
      onSnapshot(
        schoolsQuery,
        (snap) => {
          const list: School[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<School, 'id'>),
          }));
          setSchools(list);
          setDataLoading(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'schools'),
      ),
    );

    // 2. Exams listener (public questions without answer keys)
    const examsQuery = isAdmin
      ? collection(db, 'exams')
      : query(collection(db, 'exams'), where('isActive', '==', true));

    unsubs.push(
      onSnapshot(
        examsQuery,
        (snap) => {
          const list: Exam[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Exam, 'id'>),
          }));
          setExams(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'exams'),
      ),
    );

    // 3. Admin-only listeners: submissions, examKeys, gradeRecords
    if (isAdmin && user) {
      unsubs.push(
        onSnapshot(
          collection(db, 'submissions'),
          (snap) => {
            const list: Submission[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Submission, 'id'>),
            }));
            setSubmissions(list);
            setSubmissionsLoaded(true);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'submissions'),
        ),
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'examKeys'),
          (snap) => {
            const map: Record<string, ExamKey> = {};
            for (const d of snap.docs) {
              map[d.id] = { id: d.id, ...(d.data() as Omit<ExamKey, 'id'>) };
            }
            setExamKeys(map);
            setKeysLoaded(true);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'examKeys'),
        ),
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'gradeRecords'),
          (snap) => {
            const map: Record<string, GradeRecord> = {};
            for (const d of snap.docs) {
              map[d.id] = { id: d.id, ...(d.data() as Omit<GradeRecord, 'id'>) };
            }
            setGradeRecords(map);
            setGradesLoaded(true);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'gradeRecords'),
        ),
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'students'),
          (snap) => {
            const list: Student[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Student, 'id'>),
            }));
            setStudents(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'students'),
        ),
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'examSessions'),
          (snap) => {
            const list: ExamSession[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ExamSession, 'id'>),
            }));
            setExamSessions(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'examSessions'),
        ),
      );
    } else {
      setSubmissions([]);
      setExamKeys({});
      setGradeRecords({});
      setStudents([]);
      setExamSessions([]);
      setKeysLoaded(false);
      setSubmissionsLoaded(false);
      setGradesLoaded(false);
    }

    // 4. Super Admin-only listener: adminEmails
    if (isSuperAdmin && user) {
      unsubs.push(
        onSnapshot(
          collection(db, 'adminEmails'),
          (snap) => {
            const list: AdminEmail[] = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AdminEmail, 'id'>),
            }));
            setAdminEmails(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'adminEmails'),
        ),
      );
    } else {
      setAdminEmails([]);
    }

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authLoading, user, isAdmin, isSuperAdmin]);

  // Automatically compute & persist missing gradeRecords when Admin is active
  useEffect(() => {
    if (!user || !isAdmin || !keysLoaded || !submissionsLoaded || !gradesLoaded) return;
    if (syncingGradesRef.current) return;

    syncingGradesRef.current = true;
    void syncMissingGradeRecords(user.uid, submissions, examKeys, gradeRecords).finally(
      () => {
        syncingGradesRef.current = false;
      },
    );
  }, [user, isAdmin, keysLoaded, submissionsLoaded, gradesLoaded, submissions, examKeys, gradeRecords]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.',
      );
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setCurrentView('home');
  };

  return (
    <div className="min-h-screen flex flex-col app-shell text-slate-900">
      <TopNav
        onNavigate={setCurrentView}
        currentView={currentView}
        user={user}
        authLoading={authLoading}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {authError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 w-full">
          <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700">
            {authError}
          </div>
        </div>
      )}

      <div className="flex-1">
        {currentView === 'home' && (
          <PortalHome
            user={user}
            isAdmin={isAdmin}
            schoolCount={schools.filter((s) => s.isActive).length}
            examCount={exams.filter((e) => e.isActive).length}
            onNavigate={setCurrentView}
            onSignIn={() => void handleSignIn()}
          />
        )}

        {currentView === 'student' && (
          <StudentCatPortal
            schools={schools}
            exams={exams}
            loading={dataLoading}
          />
        )}

        {currentView === 'admin' && (
          isAdmin && user ? (
            <AdminDashboard
              user={user}
              isSuperAdmin={isSuperAdmin}
              adminEmails={adminEmails}
              schools={schools}
              students={students}
              exams={exams}
              examKeys={examKeys}
              examSessions={examSessions}
              submissions={submissions}
              gradeRecords={gradeRecords}
              loading={dataLoading}
            />
          ) : (
            <main className="max-w-xl mx-auto px-4 sm:px-6 py-16">
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
                <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Akses Khusus Administrator
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Dashboard admin dan rekap nilai hanya dapat diakses oleh akun administrator yang terdaftar oleh Super Admin.
                </p>
                <button
                  type="button"
                  onClick={() => setCurrentView('student')}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors cursor-pointer"
                >
                  Ke Portal Ujian CAT Siswa
                </button>
              </div>
            </main>
          )
        )}

        {currentView === 'guide' && (
          <GuideView onNavigate={setCurrentView} isAdmin={isAdmin} />
        )}
      </div>

      <footer className="portal-footer print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>TKA <span className="footer-dot">·</span> Tes Kemampuan Akademik</span>
          <span>© 2026 Ade Setiawan. All rights reserved.</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
