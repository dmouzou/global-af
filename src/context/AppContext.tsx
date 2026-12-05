import { isCountryCode } from '../data/countryMeta';
import { useCountries } from '../lib/useCountries';
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  User,
  CountryConfig,
  EthicalIndicators,
  Task,
  TaskSubmission,
  Course,
  VCFResource,
  LedgerEntry,
  WithdrawalRequest,
  CommunityPost,
  SupportTicket,
  NotificationItem,
  AuditLogItem,
  RiskAlert,
  AdminUser,
  AdminRefund,
  AffiliationCommission,
  Wallet,
  CountryCode,
  UserRole
} from '../types';
import {
  COUNTRIES_CONFIG,
  INITIAL_COURSES,
  INITIAL_VCF_RESOURCES
} from '../data/initialData';
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  sendEmailVerification,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import {
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
  Timestamp
} from 'firebase/firestore';
import {
  auth,
  db,
  registerUserCallable,
  requestWithdrawalCallable,
  initiateOnlinePaymentCallable,
  PaymentMethod,
  requestPaymentRetractionCallable,
  adminProcessWithdrawalCallable,
  updateMyProfileCallable,
  setSpendingLimitCallable,
  getMyAffiliationCallable,
  runAiToolCallable,
  adminSaveMissionCallable,
  adminSetUserStatusCallable,
  adminSetUserRoleCallable,
  adminProcessRefundCallable,
  adminSetMissionStatusCallable,
  submitMissionProofCallable,
  adminReviewSubmissionCallable,
  AffiliationStats,
  RegisterUserInput
} from '../lib/firebase';

type OperatorLabel = 'Wave' | 'Orange Money' | 'MTN MoMo' | 'Moov Money';
type ServerOperator = 'wave' | 'orange_money' | 'mtn_momo' | 'moov_money';
type ActionResult = { success: boolean; message: string };

const FINANCE_ROLES: UserRole[] = ['financial_manager', 'admin', 'super_admin'];
const CONTENT_ROLES: UserRole[] = ['content_manager', 'admin', 'super_admin'];
const MODERATION_ROLES: UserRole[] = ['moderator', 'content_manager', 'admin', 'super_admin'];
const SUPPORT_ROLES: UserRole[] = ['support', 'admin', 'super_admin'];
const ADMIN_ROLES: UserRole[] = ['admin', 'super_admin'];

/** Mission créée depuis le back-office (le code de fin reste côté serveur). */
export type NewMission = Omit<Task, 'id' | 'quotaCurrent'> & { completionCode?: string };

interface AppContextType {
  currentUser: User | null;
  isLoadingAuth: boolean;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signup: (input: RegisterUserInput) => Promise<{ success: boolean; error?: string }>;
  /** Envoie le lien de réinitialisation. La réponse est neutre : on ne révèle pas si le compte existe. */
  requestPasswordReset: (email: string) => Promise<{ success: boolean; message: string }>;
  logout: () => Promise<void>;
  resendEmailVerification: () => Promise<ActionResult>;
  /** Recharge l'état de vérification (après clic sur le lien reçu par e-mail). */
  refreshEmailVerification: () => Promise<boolean>;
  updateProfile: (updatedData: Partial<Pick<User, 'firstName' | 'lastName' | 'city' | 'bio' | 'defaultPayoutOperator'>>) => Promise<ActionResult>;
  selectedCountry: CountryConfig;
  setCountryCode: (code: CountryCode) => void;
  
  // Wallet & Ledger
  wallet: Wallet;
  ledger: LedgerEntry[];
  withdrawals: WithdrawalRequest[];
  /** Tous les retraits (réservé à la finance : back-office). */
  adminWithdrawals: WithdrawalRequest[];
  requestWithdrawal: (
    operator: 'Wave' | 'Orange Money' | 'MTN MoMo' | 'Moov Money', 
    phone: string, 
    amount: number
  ) => Promise<{ success: boolean; message: string }>;
  processWithdrawalAdmin: (
    withdrawalId: string, 
    action: 'approve' | 'payout_initiated' | 'paid' | 'failed' | 'reject' | 'reconcile',
    reasonOrReference?: string
  ) => Promise<ActionResult>;
  /** Ouvre le guichet de paiement sécurisé (Mobile Money ou carte Visa) pour un pack. */
  startActivationPayment: (
    plan: 'standard' | 'premium' | 'business',
    method: PaymentMethod,
    billing?: { address: string; city: string; zipCode: string },
    acceptedNoRefund?: boolean
  ) => Promise<{ success: boolean; message: string; checkoutUrl?: string }>;
  requestRetractionRefund: (reason: string) => Promise<{ success: boolean; message: string }>;
  updateMonthlySpendingLimit: (amount: number) => Promise<ActionResult>;

  // Tasks & Micro-jobs
  /** Missions publiées (catalogue public). */
  tasks: Task[];
  /** Toutes les missions, brouillons compris (contenu / administration). */
  adminMissions: Task[];
  /** Participations du membre connecté. */
  submissions: TaskSubmission[];
  /** Participations en attente de revue (modération / administration). */
  adminSubmissions: TaskSubmission[];
  submitTaskProof: (taskId: string, proofType: 'url' | 'text', content: string) => Promise<ActionResult>;
  reviewSubmissionAdmin: (submissionId: string, status: 'approved' | 'rejected', feedback?: string) => Promise<ActionResult>;
  createTaskAdmin: (newTask: NewMission, missionId?: string) => Promise<ActionResult>;
  setMissionStatusAdmin: (missionId: string, status: Task['status']) => Promise<ActionResult>;

  // Academy & Quiz
  courses: Course[];
  userCertificates: Array<{ courseId: string; courseTitle: string; issueDate: string; score: number }>;
  enrollInCourse: (courseId: string) => void;
  submitCourseQuiz: (courseId: string, userAnswers: Record<string, number>) => { passed: boolean; score: number; pointsEarned: number };

  // AI Tools
  runAITool: (
    toolType: 'copywriter' | 'marketing_ideas' | 'summarizer' | 'prompts',
    input: string,
    tone?: string
  ) => Promise<{ success: boolean; text: string; remaining?: number; dailyLimit?: number }>;
  isAILoading: boolean;

  // VCF Resources
  vcfResources: VCFResource[];
  downloadVCFResource: (resourceId: string) => ActionResult;

  // Community
  posts: CommunityPost[];
  createPost: (content: string, category: CommunityPost['category']) => ActionResult;
  likePost: (postId: string) => ActionResult;
  reportPost: (postId: string) => ActionResult;

  // Support
  tickets: SupportTicket[];
  createTicket: (subject: string, category: SupportTicket['category'], priority: SupportTicket['priority'], message: string) => ActionResult;
  replyTicket: (ticketId: string, message: string) => ActionResult;
  resolveTicketAdmin: (ticketId: string) => ActionResult;

  // Affiliation (données réelles : comptage serveur + commissions du membre)
  affiliation: { stats: AffiliationStats | null; commissions: AffiliationCommission[]; loading: boolean; error: boolean };
  refreshAffiliation: () => Promise<void>;

  // Notifications
  notifications: NotificationItem[];
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  // Audit & Ethics & Risk
  auditLogs: AuditLogItem[];
  riskAlerts: RiskAlert[];
  /** Membres (support, administration). */
  adminUsers: AdminUser[];
  /** Remboursements en attente ou payés (finance). */
  adminRefunds: AdminRefund[];
  setUserStatusAdmin: (uid: string, status: 'active' | 'suspended', reason: string) => Promise<ActionResult>;
  setUserRoleAdmin: (uid: string, role: UserRole) => Promise<ActionResult>;
  processRefundAdmin: (refundId: string, providerReference: string) => Promise<ActionResult>;
  /** null tant qu'aucun indicateur réel n'est calculé (condition 3). */
  ethicalIndicators: EthicalIndicators | null;
}

export const AppContext = createContext<AppContextType | undefined>(undefined);

const OPERATOR_MAP: Record<OperatorLabel, ServerOperator> = {
  'Wave': 'wave',
  'Orange Money': 'orange_money',
  'MTN MoMo': 'mtn_momo',
  'Moov Money': 'moov_money',
};
const OPERATOR_LABEL: Record<string, OperatorLabel> = {
  wave: 'Wave',
  orange_money: 'Orange Money',
  mtn_momo: 'MTN MoMo',
  moov_money: 'Moov Money',
};

const NOT_AVAILABLE = (what: string): ActionResult => ({
  success: false,
  message: `${what} n'est pas encore disponible. Aucune donnée n'a été enregistrée.`
});

/** Date lisible AAAA-MM-JJ HH:mm depuis un Timestamp Firestore. */
const fmtDate = (v: unknown): string => {
  const t = v as { toDate?: () => Date } | null | undefined;
  const d = t && typeof t.toDate === 'function' ? t.toDate() : null;
  return d ? d.toISOString().replace('T', ' ').slice(0, 16) : '';
};

/** Message d'erreur lisible d'une Cloud Function (messages métier en français). */
const fnError = (err: unknown, fallback: string): string => {
  const e = err as { message?: string; code?: string };
  if (e?.code === 'functions/unauthenticated') return 'Connexion requise.';
  if (e?.code === 'functions/resource-exhausted') return 'Trop de demandes. Réessayez plus tard.';
  if (e?.message && e.message !== 'internal' && e.message !== 'INTERNAL') return e.message;
  return fallback;
};

/**
 * Document ledger serveur → ligne du grand livre.
 * Phases des retraits : reserve (demande), rejected/failed (libération du
 * montant = remboursement), paid (versement).
 */
const mapLedger = (id: string, d: any): LedgerEntry => {
  const phase: string = d.phase ?? '';
  const released = d.type === 'withdrawal' && (phase === 'rejected' || phase === 'failed');
  return {
    id,
    userId: d.userId,
    amount: Number(d.posting?.amount ?? 0),
    currency: d.currency || 'XOF',
    type: released ? 'refund' : d.type,
    origin: released ? `Retrait non abouti — montant rendu à votre solde (${phase === 'failed' ? 'échec' : 'rejet'})` : (d.origin || ''),
    status: d.type === 'withdrawal' && phase === 'reserve' ? 'pending' : 'completed',
    date: fmtDate(d.createdAt),
    reference: id,
    operatorReference: d.meta?.providerReference || undefined,
  };
};

const mapWithdrawal = (id: string, d: any, userName: string): WithdrawalRequest => ({
  id,
  userId: d.userId,
  userName,
  userPhone: d.payoutPhone || '',
  amount: Number(d.amount ?? 0),
  fees: Number(d.fee ?? 0),
  netAmount: Number(d.net ?? 0),
  currency: d.currency || 'XOF',
  operator: OPERATOR_LABEL[d.operator] || 'Wave',
  operatorPhone: d.payoutPhone || '',
  status: d.status,
  requestedAt: fmtDate(d.requestedAt),
  processedAt: d.processedAt ? fmtDate(d.processedAt) : undefined,
  transactionRef: d.providerReference || undefined,
  rejectReason: d.rejectReason || undefined,
});

const mapTask = (id: string, d: any): Task => ({
  id,
  title: d.title || '',
  category: d.category,
  description: d.description || '',
  instructions: Array.isArray(d.instructions) ? d.instructions : [],
  rewardAmount: Number(d.rewardAmount ?? 0),
  currency: d.currency || 'XOF',
  quotaMax: Number(d.quotaMax ?? 0),
  quotaCurrent: Number(d.quotaCurrent ?? 0),
  requiredLevel: d.requiredLevel || 'Starter',
  countries: Array.isArray(d.countries) ? d.countries : [],
  isPremiumOnly: d.isPremiumOnly === true,
  startDate: d.startDate || '',
  endDate: d.endDate || '',
  targetPlatform: d.targetPlatform || undefined,
  targetUrl: d.targetUrl || undefined,
  verificationType: d.verificationType || 'manual',
  status: d.status || 'draft',
});

const mapSubmission = (id: string, d: any): TaskSubmission => ({
  id,
  taskId: d.missionId || '',
  taskTitle: d.missionTitle || '',
  userId: d.userId || '',
  userName: d.userName || '',
  submittedAt: fmtDate(d.submittedAt),
  proofType: d.proofType || 'text',
  proofContent: d.proofContent || '',
  status: d.status || 'pending',
  feedback: d.feedback || undefined,
  rewardAmount: Number(d.rewardAmount ?? 0),
  verifiedAt: d.reviewedAt ? fmtDate(d.reviewedAt) : undefined,
  verifiedBy: d.reviewedBy || undefined,
});

const detailsText = (d: unknown): string =>
  d && typeof d === 'object'
    ? Object.entries(d as Record<string, unknown>).map(([k, v]) => `${k} : ${v === null || v === undefined ? '—' : String(v)}`).join(' · ')
    : '';

const mapAuditLog = (id: string, d: any): AuditLogItem => ({
  id,
  timestamp: fmtDate(d.createdAt),
  actorName: d.actorUid ? `Compte …${String(d.actorUid).slice(-6)}` : (d.actorRole === 'system' ? 'Système' : 'Anonyme'),
  actorRole: d.actorRole,
  action: d.action || '',
  details: `${d.target ? `Cible …${String(d.target).slice(-8)} · ` : ''}${detailsText(d.details)}`,
  complianceRule: d.rule || undefined,
});

const mapRiskAlert = (id: string, d: any): RiskAlert => ({
  id,
  timestamp: fmtDate(d.createdAt),
  userId: d.userId || '',
  type: d.type,
  severity: d.severity || 'low',
  details: typeof d.details === 'string' ? d.details : detailsText(d.details),
  resolved: d.resolved === true,
});

const mapAdminUser = (id: string, d: any): AdminUser => ({
  id,
  firstName: d.firstName || '',
  lastName: d.lastName || '',
  email: d.email || '',
  phone: d.phone || '',
  country: d.country || '',
  role: d.role || 'member',
  status: d.status || 'active',
  statusReason: d.statusReason || undefined,
  memberNumber: d.memberNumber || undefined,
  isActivated: d.isActivated === true,
  plan: d.subscriptionPlan || (d.entryPass ? 'standard' : 'free'),
  createdAt: fmtDate(d.createdAt) || String(d.createdAtLabel || ''),
});

const mapRefund = (id: string, d: any): AdminRefund => ({
  id,
  userId: d.userId || '',
  paymentId: d.paymentId || id,
  amount: Number(d.amount ?? 0),
  fee: Number(d.fee ?? 0),
  refundAmount: Number(d.refundAmount ?? 0),
  currency: d.currency || 'XOF',
  method: d.method || '',
  provider: d.provider || '',
  status: d.status || 'pending',
  reason: d.reason || '',
  createdAt: fmtDate(d.createdAt),
  providerReference: d.providerReference || undefined,
});

const mapNotification = (id: string, d: any): NotificationItem => ({
  id,
  userId: d.userId,
  title: d.title || '',
  message: d.message || '',
  type: d.type || 'system',
  timestamp: fmtDate(d.createdAt),
  read: Boolean(d.read),
  link: d.link,
});

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Firebase Auth & Live Profile State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [firestoreBalances, setFirestoreBalances] = useState<{
    available: number;
    pending: number;
    reserved: number;
    currency: string;
  } | null>(null);

  const [selectedCountryCode, setSelectedCountryCode] = useState<CountryCode>('CI');
  // Règles du pays lues en direct (retrait minimum, frais, opérateurs) ; le repli statique ne couvre que la Côte d'Ivoire.
  const liveCountries = useCountries();
  const selectedCountry: CountryConfig = liveCountries.all.find(c => c.code === selectedCountryCode) || COUNTRIES_CONFIG[selectedCountryCode] || COUNTRIES_CONFIG.CI;

  // Données personnelles : lues UNIQUEMENT depuis Firestore pour l'utilisateur connecté.
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [adminWithdrawals, setAdminWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [affiliationStats, setAffiliationStats] = useState<AffiliationStats | null>(null);
  const [affiliationCommissions, setAffiliationCommissions] = useState<AffiliationCommission[]>([]);
  const [affiliationLoading, setAffiliationLoading] = useState(false);
  const [affiliationError, setAffiliationError] = useState(false);

  // Catalogues non personnels (démonstration, en attente des modules serveur).
  const [tasks, setTasks] = useState<Task[]>([]);
  const [adminMissions, setAdminMissions] = useState<Task[]>([]);
  const [submissions, setSubmissions] = useState<TaskSubmission[]>([]);
  const [adminSubmissions, setAdminSubmissions] = useState<TaskSubmission[]>([]);
  const [courses, setCourses] = useState<Course[]>(
    INITIAL_COURSES.map(c => ({ ...c, enrolledUserIds: [] }))
  );
  const [vcfResources] = useState<VCFResource[]>(INITIAL_VCF_RESOURCES);

  // Modules sans stockage serveur : aucune donnée n'est inventée ni simulée.
  const posts: CommunityPost[] = [];
  const tickets: SupportTicket[] = [];
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [riskAlerts, setRiskAlerts] = useState<RiskAlert[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminRefunds, setAdminRefunds] = useState<AdminRefund[]>([]);
  const userCertificates: Array<{ courseId: string; courseTitle: string; issueDate: string; score: number }> = [];
  const ethicalIndicators: EthicalIndicators | null = null;
  const [isAILoading, setIsAILoading] = useState<boolean>(false);

  const authGeneration = useRef(0);

  // Catalogue public des missions publiées (lecture libre, écriture serveur).
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'missions'), where('status', '==', 'published'), limit(200)),
      (snap) => {
        setTasks(snap.docs.map(x => mapTask(x.id, x.data())).sort((a, b) => a.endDate.localeCompare(b.endDate)));
      },
      (err) => console.warn('Lecture des missions refusée:', err.code)
    );
    return () => unsub();
  }, []);

  // Écoute temps réel : un seul abonnement par session, TOUS résiliés à chaque
  // changement d'utilisateur (sinon le profil d'un ancien compte pourrait
  // réapparaître après une reconnexion).
  useEffect(() => {
    let unsubs: Array<() => void> = [];
    const clearListeners = () => {
      unsubs.forEach(u => u());
      unsubs = [];
    };
    const resetPersonalState = () => {
      setCurrentUser(null);
      setFirestoreBalances(null);
      setLedger([]);
      setWithdrawals([]);
      setAdminWithdrawals([]);
      setNotifications([]);
      setAffiliationStats(null);
      setAffiliationCommissions([]);
      setAffiliationError(false);
      setSubmissions([]);
      setAdminSubmissions([]);
      setAdminMissions([]);
      setAuditLogs([]);
      setRiskAlerts([]);
      setAdminUsers([]);
      setAdminRefunds([]);
      setCourses(INITIAL_COURSES.map(c => ({ ...c, enrolledUserIds: [] })));
    };

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser: FirebaseUser | null) => {
      const generation = ++authGeneration.current;
      clearListeners();
      resetPersonalState();

      if (!firebaseUser) {
        setIsLoadingAuth(false);
        return;
      }

      const token = await firebaseUser.getIdTokenResult();
      if (generation !== authGeneration.current) return; // utilisateur changé entre-temps
      const claimRole = (token.claims.role as UserRole | undefined) || 'member';
      const uid = firebaseUser.uid;

      unsubs.push(onSnapshot(doc(db, 'users', uid), (snap) => {
        if (generation !== authGeneration.current) return;
        if (!snap.exists()) {
          // Profil serveur pas encore créé : aucun espace n'est affiché.
          setCurrentUser(null);
          setIsLoadingAuth(false);
          return;
        }
        const d = snap.data();
        const created = d.createdAt && typeof d.createdAt.toDate === 'function'
          ? d.createdAt.toDate().toLocaleDateString('fr-FR')
          : '';
        const pending = d.pendingSpendingLimit as { amount: number; effectiveAtMs: number } | null | undefined;
        // Accès effectif (même règle que le serveur) : un abonnement échu ne compte plus,
        // le Pass d'entrée n'expire pas.
        const expiresAt: Date | null = d.subscriptionExpiresAt && typeof d.subscriptionExpiresAt.toDate === 'function'
          ? d.subscriptionExpiresAt.toDate()
          : null;
        const entryPass = d.entryPass === true;
        const subActive = (d.subscriptionPlan === 'premium' || d.subscriptionPlan === 'business')
          && !!expiresAt && expiresAt.getTime() > Date.now();
        const effectivePlan: User['subscriptionPlan'] = subActive ? d.subscriptionPlan : entryPass ? 'standard' : 'free';
        setCurrentUser({
          id: uid,
          firstName: d.firstName || '',
          lastName: d.lastName || '',
          email: firebaseUser.email || d.email || '',
          phone: d.phone || '',
          country: (d.country as CountryCode) || 'CI',
          // Le rôle de référence est le claim signé, pas le document.
          role: claimRole,
          isActivated: effectivePlan !== 'free',
          entryPass,
          subscriptionExpiresAt: subActive && expiresAt ? expiresAt.toISOString() : undefined,
          activationDate: d.activationDate ? String(d.activationDate).slice(0, 10) : undefined,
          subscriptionPlan: effectivePlan,
          referralCode: d.referralCode || '',
          referredBy: d.referredBy || d.referredByUid,
          level: d.level || 'Starter',
          points: Number(d.points ?? 0),
          isEmailVerified: Boolean(firebaseUser.emailVerified),
          spendingLimitMonthly: Number(d.spendingLimitMonthly ?? 50000),
          pendingSpendingLimit: pending ?? undefined,
          spentThisMonth: d.spentMonth === new Date().toISOString().slice(0, 7) ? Number(d.spentThisMonth ?? 0) : 0,
          createdAt: created,
          city: d.city || '',
          defaultPayoutOperator: d.defaultPayoutOperator ? (OPERATOR_LABEL[d.defaultPayoutOperator] || d.defaultPayoutOperator) : undefined,
          bio: d.bio || '',
          memberNumber: d.memberNumber || undefined
        });
        if (d.country && isCountryCode(d.country)) {
          setSelectedCountryCode(d.country as CountryCode);
        }
        setIsLoadingAuth(false);
      }, (error) => {
        console.warn('Lecture du profil refusée:', error.code);
        setIsLoadingAuth(false);
      }));

      unsubs.push(onSnapshot(doc(db, 'wallets', uid), (snap) => {
        if (generation !== authGeneration.current) return;
        if (snap.exists()) {
          const w = snap.data();
          setFirestoreBalances({
            available: w.available ?? 0,
            pending: w.pending ?? 0,
            reserved: w.reserved ?? 0,
            currency: w.currency || 'XOF'
          });
        } else {
          setFirestoreBalances({ available: 0, pending: 0, reserved: 0, currency: 'XOF' });
        }
      }, (err) => console.warn('Lecture du wallet refusée:', err.code)));

      unsubs.push(onSnapshot(
        query(collection(db, 'ledger'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          if (generation !== authGeneration.current) return;
          setLedger(snap.docs.map(x => mapLedger(x.id, x.data())));
        },
        (err) => console.warn('Lecture du ledger refusée:', err.code)
      ));

      unsubs.push(onSnapshot(
        query(collection(db, 'withdrawals'), where('userId', '==', uid), orderBy('requestedAt', 'desc'), limit(100)),
        (snap) => {
          if (generation !== authGeneration.current) return;
          setWithdrawals(snap.docs.map(x => mapWithdrawal(x.id, x.data(), '')));
        },
        (err) => console.warn('Lecture des retraits refusée:', err.code)
      ));

      unsubs.push(onSnapshot(
        query(collection(db, 'notifications'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          if (generation !== authGeneration.current) return;
          setNotifications(snap.docs.map(x => mapNotification(x.id, x.data())));
        },
        (err) => console.warn('Lecture des notifications refusée:', err.code)
      ));

      unsubs.push(onSnapshot(
        query(collection(db, 'commissions'), where('beneficiaryUid', '==', uid), orderBy('createdAt', 'desc'), limit(200)),
        (snap) => {
          if (generation !== authGeneration.current) return;
          setAffiliationCommissions(snap.docs.map(x => {
            const d = x.data();
            return {
              id: x.id,
              level: d.level === 2 ? 2 : 1,
              amount: Number(d.amount ?? 0),
              status: d.status,
              date: fmtDate(d.createdAt),
              matureAt: fmtDate(d.matureAt),
            } as AffiliationCommission;
          }));
        },
        (err) => console.warn('Lecture des commissions refusée:', err.code)
      ));

      unsubs.push(onSnapshot(
        query(collection(db, 'submissions'), where('userId', '==', uid), limit(200)),
        (snap) => {
          if (generation !== authGeneration.current) return;
          setSubmissions(snap.docs.map(x => mapSubmission(x.id, x.data())));
        },
        (err) => console.warn('Lecture des participations refusée:', err.code)
      ));

      if (MODERATION_ROLES.includes(claimRole)) {
        unsubs.push(onSnapshot(
          query(collection(db, 'submissions'), where('status', '==', 'pending'), limit(200)),
          (snap) => {
            if (generation !== authGeneration.current) return;
            setAdminSubmissions(snap.docs.map(x => mapSubmission(x.id, x.data())));
          },
          (err) => console.warn('Lecture admin des participations refusée:', err.code)
        ));
      }

      if (CONTENT_ROLES.includes(claimRole)) {
        unsubs.push(onSnapshot(
          query(collection(db, 'missions'), limit(300)),
          (snap) => {
            if (generation !== authGeneration.current) return;
            setAdminMissions(snap.docs.map(x => mapTask(x.id, x.data())));
          },
          (err) => console.warn('Lecture admin des missions refusée:', err.code)
        ));
      }

      if (FINANCE_ROLES.includes(claimRole)) {
        unsubs.push(onSnapshot(
          query(collection(db, 'withdrawals'), orderBy('requestedAt', 'desc'), limit(200)),
          (snap) => {
            if (generation !== authGeneration.current) return;
            setAdminWithdrawals(snap.docs.map(x => mapWithdrawal(x.id, x.data(), `Membre …${String(x.data().userId).slice(-6)}`)));
          },
          (err) => console.warn('Lecture admin des retraits refusée:', err.code)
        ));
        unsubs.push(onSnapshot(
          query(collection(db, 'risk_events'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => { if (generation === authGeneration.current) setRiskAlerts(snap.docs.map(x => mapRiskAlert(x.id, x.data()))); },
          (err) => console.warn('Lecture des alertes de risque refusée:', err.code)
        ));
        unsubs.push(onSnapshot(
          query(collection(db, 'refunds'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => { if (generation === authGeneration.current) setAdminRefunds(snap.docs.map(x => mapRefund(x.id, x.data()))); },
          (err) => console.warn('Lecture des remboursements refusée:', err.code)
        ));
      }

      if (SUPPORT_ROLES.includes(claimRole)) {
        unsubs.push(onSnapshot(
          query(collection(db, 'users'), limit(300)),
          (snap) => { if (generation === authGeneration.current) setAdminUsers(snap.docs.map(x => mapAdminUser(x.id, x.data()))); },
          (err) => console.warn('Lecture des membres refusée:', err.code)
        ));
      }

      if (ADMIN_ROLES.includes(claimRole)) {
        unsubs.push(onSnapshot(
          query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(150)),
          (snap) => { if (generation === authGeneration.current) setAuditLogs(snap.docs.map(x => mapAuditLog(x.id, x.data()))); },
          (err) => console.warn('Lecture du journal d\'audit refusée:', err.code)
        ));
      }
    });

    return () => {
      clearListeners();
      unsubscribeAuth();
    };
  }, []);

  // Auth actions
  const login = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pass);
      return { success: true };
    } catch (err: any) {
      const msg = err.code === 'auth/invalid-credential'
        ? 'Adresse e-mail ou mot de passe incorrect.'
        : err.code === 'auth/user-disabled'
          ? 'Ce compte est suspendu. Écrivez à contact@ahglobal.com pour en connaître la raison.'
          : (err.message || 'Échec de connexion.');
      return { success: false, error: msg };
    }
  };

  const requestPasswordReset = async (email: string): Promise<{ success: boolean; message: string }> => {
    const neutral = "Si un compte existe avec cette adresse, un e-mail de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.";
    const clean = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(clean)) return { success: false, message: 'Saisissez une adresse e-mail valide.' };
    try {
      await sendPasswordResetEmail(auth, clean);
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') return { success: false, message: 'Trop de demandes. Réessayez dans quelques minutes.' };
      if (err?.code === 'auth/invalid-email') return { success: false, message: 'Saisissez une adresse e-mail valide.' };
      // user-not-found et autres : même réponse neutre.
    }
    return { success: true, message: neutral };
  };

  const signup = async (input: RegisterUserInput): Promise<{ success: boolean; error?: string }> => {
    try {
      await registerUserCallable(input);
      if (input.password) {
        const cred = await signInWithEmailAndPassword(auth, input.email.trim(), input.password);
        // Sans cet envoi, personne ne recevrait jamais le lien de confirmation,
        // et les retraits/paiements (e-mail vérifié exigé) resteraient bloqués.
        try { await sendEmailVerification(cred.user); } catch (e) { console.warn('Envoi du lien de confirmation impossible:', e); }
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: fnError(err, 'Échec de création du compte.') };
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await signOut(auth); // l'écouteur d'authentification vide toutes les données
    } catch (e) {
      console.error('Logout error:', e);
    }
  };

  const resendEmailVerification = async (): Promise<ActionResult> => {
    const u = auth.currentUser;
    if (!u) return { success: false, message: 'Connexion requise.' };
    try {
      await sendEmailVerification(u);
      return { success: true, message: `Un e-mail de confirmation vient d'être envoyé à ${u.email}.` };
    } catch (err: any) {
      return {
        success: false,
        message: err?.code === 'auth/too-many-requests'
          ? 'Trop de demandes. Réessayez dans quelques minutes.'
          : "L'e-mail n'a pas pu être envoyé. Réessayez."
      };
    }
  };

  const refreshEmailVerification = async (): Promise<boolean> => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    await u.getIdToken(true); // le jeton porte email_verified, exigé côté serveur
    setCurrentUser(prev => prev ? { ...prev, isEmailVerified: u.emailVerified } : prev);
    return u.emailVerified;
  };

  // Solde : valeurs du serveur uniquement (jamais recalculées dans le navigateur).
  const wallet: Wallet = {
    userId: currentUser?.id || '',
    availableBalance: firestoreBalances?.available ?? 0,
    pendingBalance: firestoreBalances?.pending ?? 0,
    bonusBalance: ledger.filter(l => l.type === 'bonus' && l.status === 'completed').reduce((a, l) => a + l.amount, 0),
    commissionBalance: ledger.filter(l => l.type === 'commission' && l.status === 'completed').reduce((a, l) => a + l.amount, 0),
    reservedBalance: firestoreBalances?.reserved ?? 0,
    points: currentUser?.points || 0,
    currency: selectedCountry.currency
  };

  const updateProfile: AppContextType['updateProfile'] = async (updatedData) => {
    if (!currentUser) return { success: false, message: 'Connexion requise.' };
    try {
      await updateMyProfileCallable({
        ...updatedData,
        defaultPayoutOperator: updatedData.defaultPayoutOperator
          ? OPERATOR_MAP[updatedData.defaultPayoutOperator]
          : undefined
      });
      return { success: true, message: 'Profil mis à jour.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'La mise à jour du profil a échoué.') };
    }
  };

  // Le pays d'un compte est fixé à l'inscription ; ce réglage ne change que l'affichage.
  const setCountryCode = (code: CountryCode) => {
    setSelectedCountryCode(code);
  };

  // Retrait : toute la logique (solde, minimum, frais, réservation) est côté serveur.
  const requestWithdrawal = async (
    operator: OperatorLabel,
    _phone: string,
    amount: number
  ): Promise<ActionResult> => {
    if (!currentUser) return { success: false, message: 'Connexion requise pour effectuer un retrait.' };
    if (!currentUser.isEmailVerified) {
      return { success: false, message: 'Confirmez votre adresse e-mail avant de demander un retrait.' };
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      return { success: false, message: 'Montant invalide.' };
    }
    try {
      // Un identifiant unique par ouverture du formulaire rend l'appel idempotent.
      const res = await requestWithdrawalCallable({
        amount,
        operator: OPERATOR_MAP[operator] || 'wave',
        requestId: `wd_${currentUser.id.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      });
      return {
        success: true,
        message: res.data.duplicate
          ? 'Cette demande a déjà été enregistrée.'
          : `Votre demande de retrait de ${amount.toLocaleString('fr-FR')} ${selectedCountry.currency} vers ${operator} est enregistrée. Elle sera contrôlée avant paiement, sur le numéro Mobile Money de votre inscription.`
      };
    } catch (err) {
      return { success: false, message: fnError(err, 'Erreur lors de la demande de retrait.') };
    }
  };

  // Traitement finance : aucune mise à jour locale, l'écoute Firestore reflète l'état réel.
  const processWithdrawalAdmin: AppContextType['processWithdrawalAdmin'] = async (withdrawalId, action, reasonOrReference) => {
    if (!currentUser || !FINANCE_ROLES.includes(currentUser.role)) {
      return { success: false, message: 'Action non autorisée.' };
    }
    const serverAction = ({
      approve: 'approve',
      payout_initiated: 'mark_payout_initiated',
      paid: 'confirm_paid',
      failed: 'mark_failed',
      reject: 'reject',
      reconcile: 'reconcile'
    } as const)[action];
    try {
      await adminProcessWithdrawalCallable({
        withdrawalId,
        action: serverAction,
        reason: action === 'reject' || action === 'failed' ? reasonOrReference : undefined,
        providerReference: action === 'paid' ? reasonOrReference : undefined
      });
      return { success: true, message: 'Statut du retrait mis à jour.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'Le traitement du retrait a échoué.') };
    }
  };

  // Activation : le compte n'est activé QUE par la confirmation de la passerelle (webhook).
  const startActivationPayment: AppContextType['startActivationPayment'] = async (plan, method, billing, acceptedNoRefund) => {
    if (!currentUser) return { success: false, message: 'Veuillez vous connecter pour activer un pack.' };
    if (!currentUser.isEmailVerified) {
      return { success: false, message: 'Confirmez votre adresse e-mail avant de payer.' };
    }
    try {
      // Le prix est fixé par le serveur : seuls l'identifiant du pack et le moyen de paiement sont envoyés.
      const res = await initiateOnlinePaymentCallable({ method, productId: plan, billing, acceptedNoRefund });
      return {
        success: true,
        message: res.data.instructions || 'Paiement initié. Votre compte sera activé dès la confirmation du paiement.',
        checkoutUrl: res.data.checkoutUrl
      };
    } catch (err) {
      return { success: false, message: fnError(err, "Erreur lors de l'ouverture du paiement.") };
    }
  };

  const requestRetractionRefund = async (reason: string): Promise<ActionResult> => {
    // Seul le Pass d'entrée est rétractable (même si un abonnement est aussi actif).
    if (!currentUser || !currentUser.entryPass) {
      return {
        success: false,
        message: currentUser && (currentUser.subscriptionPlan === 'premium' || currentUser.subscriptionPlan === 'business')
          ? "L'abonnement n'est pas remboursable. Seul le Pass d'entrée ouvre un droit de rétractation de 7 jours."
          : "Vous n'avez aucun Pass d'entrée actif éligible à la rétractation."
      };
    }
    try {
      const res = await requestPaymentRetractionCallable({ reason });
      return { success: res.data.success, message: res.data.message };
    } catch (err) {
      return { success: false, message: fnError(err, 'La demande de rétractation a échoué.') };
    }
  };

  // Plafond : le serveur applique une baisse immédiatement et une hausse après 24 h.
  const updateMonthlySpendingLimit = async (amount: number): Promise<ActionResult> => {
    if (!currentUser) return { success: false, message: 'Connexion requise.' };
    try {
      const res = await setSpendingLimitCallable({ limit: amount });
      return {
        success: true,
        message: res.data.pendingSpendingLimit
          ? 'Hausse enregistrée : elle prendra effet dans 24 h (délai de réflexion).'
          : 'Plafond de dépense mensuel mis à jour.'
      };
    } catch (err) {
      return { success: false, message: fnError(err, 'Le plafond n\'a pas pu être modifié.') };
    }
  };

  // ---- Modules sans serveur : aucune récompense, aucun point, aucun message simulé ----
  const submitTaskProof: AppContextType['submitTaskProof'] = async (taskId, proofType, content) => {
    if (!currentUser) return { success: false, message: 'Connexion requise.' };
    try {
      const res = await submitMissionProofCallable({ missionId: taskId, proofType, proofContent: content });
      return {
        success: true,
        message: res.data.status === 'approved'
          ? 'Mission validée : la récompense est ajoutée à votre solde.'
          : 'Preuve reçue. Elle sera vérifiée avant le versement de la récompense.'
      };
    } catch (err) {
      return { success: false, message: fnError(err, "L'envoi de la preuve a échoué.") };
    }
  };

  const setUserStatusAdmin: AppContextType['setUserStatusAdmin'] = async (uid, status, reason) => {
    if (!currentUser || !SUPPORT_ROLES.includes(currentUser.role)) return { success: false, message: 'Action non autorisée.' };
    try {
      await adminSetUserStatusCallable({ uid, status, reason });
      return { success: true, message: status === 'suspended' ? 'Compte suspendu : la connexion est bloquée.' : 'Compte réactivé.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'Le changement de statut a échoué.') };
    }
  };

  const setUserRoleAdmin: AppContextType['setUserRoleAdmin'] = async (uid, role) => {
    if (!currentUser || currentUser.role !== 'super_admin') return { success: false, message: 'Réservé au super administrateur.' };
    try {
      await adminSetUserRoleCallable({ uid, role });
      return { success: true, message: 'Rôle mis à jour. Le membre doit se reconnecter pour que ses nouveaux droits s’appliquent.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'Le changement de rôle a échoué.') };
    }
  };

  const processRefundAdmin: AppContextType['processRefundAdmin'] = async (refundId, providerReference) => {
    if (!currentUser || !FINANCE_ROLES.includes(currentUser.role)) return { success: false, message: 'Action non autorisée.' };
    try {
      await adminProcessRefundCallable({ refundId, providerReference });
      return { success: true, message: 'Remboursement enregistré comme payé.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'Le traitement du remboursement a échoué.') };
    }
  };

  const reviewSubmissionAdmin: AppContextType['reviewSubmissionAdmin'] = async (submissionId, status, feedback) => {
    if (!currentUser || !MODERATION_ROLES.includes(currentUser.role)) {
      return { success: false, message: 'Action non autorisée.' };
    }
    try {
      await adminReviewSubmissionCallable({
        submissionId,
        action: status === 'approved' ? 'approve' : 'reject',
        feedback
      });
      return { success: true, message: status === 'approved' ? 'Participation validée et récompense créditée.' : 'Participation refusée.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'La revue de la participation a échoué.') };
    }
  };

  const createTaskAdmin: AppContextType['createTaskAdmin'] = async (m, missionId) => {
    if (!currentUser || !CONTENT_ROLES.includes(currentUser.role)) {
      return { success: false, message: 'Action non autorisée.' };
    }
    try {
      await adminSaveMissionCallable({
        missionId,
        mission: {
          title: m.title, category: m.category, description: m.description,
          instructions: m.instructions, rewardAmount: m.rewardAmount, currency: m.currency,
          quotaMax: m.quotaMax, requiredLevel: m.requiredLevel, countries: m.countries,
          isPremiumOnly: m.isPremiumOnly, startDate: m.startDate, endDate: m.endDate,
          targetPlatform: m.targetPlatform, targetUrl: m.targetUrl,
          verificationType: m.verificationType, completionCode: m.completionCode, status: m.status
        }
      });
      return { success: true, message: missionId ? 'Mission mise à jour.' : 'Mission enregistrée.' };
    } catch (err) {
      return { success: false, message: fnError(err, "L'enregistrement de la mission a échoué.") };
    }
  };

  const setMissionStatusAdmin: AppContextType['setMissionStatusAdmin'] = async (missionId, status) => {
    if (!currentUser || !CONTENT_ROLES.includes(currentUser.role)) {
      return { success: false, message: 'Action non autorisée.' };
    }
    try {
      await adminSetMissionStatusCallable({ missionId, status });
      return { success: true, message: 'Statut de la mission mis à jour.' };
    } catch (err) {
      return { success: false, message: fnError(err, 'Le changement de statut a échoué.') };
    }
  };

  const enrollInCourse = (courseId: string) => {
    if (!currentUser) return;
    setCourses(prev => prev.map(c => {
      if (c.id !== courseId || c.enrolledUserIds.includes(currentUser.id)) return c;
      return { ...c, enrolledUserIds: [...c.enrolledUserIds, currentUser.id] };
    }));
  };

  // Correction pédagogique seulement : ni points, ni certificat tant que le serveur ne les délivre pas.
  const submitCourseQuiz = (courseId: string, userAnswers: Record<string, number>) => {
    const course = courses.find(c => c.id === courseId);
    if (!course || !course.quiz || !currentUser) return { passed: false, score: 0, pointsEarned: 0 };
    let correctCount = 0;
    course.quiz.questions.forEach((q) => {
      if (userAnswers[q.id] === q.correctAnswerIndex) correctCount++;
    });
    const score = Math.round((correctCount / course.quiz.questions.length) * 100);
    return { passed: score >= course.quiz.passingScore, score, pointsEarned: 0 };
  };

  const downloadVCFResource = (resourceId: string): ActionResult => {
    if (!currentUser) return { success: false, message: 'Connexion requise pour télécharger les ressources VCF.' };
    const res = vcfResources.find(r => r.id === resourceId);
    if (!res) return { success: false, message: 'Ressource introuvable.' };
    if (res.requiredPlan === 'premium' && currentUser.subscriptionPlan === 'free') {
      return { success: false, message: 'Cette ressource nécessite un compte Premium actif.' };
    }
    return NOT_AVAILABLE('Le téléchargement des ressources VCF (droits d\'usage à valider)');
  };

  const createPost = (): ActionResult => NOT_AVAILABLE('La communauté');
  const likePost = (): ActionResult => NOT_AVAILABLE('La communauté');
  const reportPost = (): ActionResult => NOT_AVAILABLE('Le signalement de publications');
  const createTicket = (): ActionResult => NOT_AVAILABLE('Le support par tickets');
  const replyTicket = (): ActionResult => NOT_AVAILABLE('Le support par tickets');
  const resolveTicketAdmin = (): ActionResult => NOT_AVAILABLE('Le support par tickets');

  // Comptage des filleuls (serveur : les profils des autres membres ne sont pas lisibles).
  const refreshAffiliation = async (): Promise<void> => {
    if (!currentUser) return;
    setAffiliationLoading(true);
    setAffiliationError(false);
    try {
      const res = await getMyAffiliationCallable({});
      setAffiliationStats(res.data);
    } catch (err) {
      console.warn('Statistiques d\'affiliation indisponibles:', err);
      setAffiliationError(true);
    } finally {
      setAffiliationLoading(false);
    }
  };

  // Notifications : le titulaire ne peut modifier que le champ « read » (règles Firestore).
  const markNotificationAsRead = async (id: string) => {
    const target = notifications.find(n => n.id === id);
    if (!target || target.read) return;
    const batch = writeBatch(db);
    batch.update(doc(db, 'notifications', id), { read: true });
    try { await batch.commit(); } catch (e) { console.warn('Notification non marquée lue:', e); }
  };

  const markAllNotificationsRead = async () => {
    const unread = notifications.filter(n => !n.read).slice(0, 400);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach(n => batch.update(doc(db, 'notifications', n.id), { read: true }));
    try { await batch.commit(); } catch (e) { console.warn('Notifications non marquées lues:', e); }
  };

  // Outils IA : la génération se fait côté serveur (Cloud Function → Gemini). Aucune clé
  // d'IA n'existe dans le navigateur ; le serveur contrôle le Pass actif et le quota.
  const runAITool: AppContextType['runAITool'] = async (toolType, input, tone) => {
    if (!currentUser) return { success: false, text: 'Connexion requise.' };
    setIsAILoading(true);
    try {
      const res = await runAiToolCallable({ tool: toolType, input, tone });
      return {
        success: true,
        text: res.data.text,
        remaining: res.data.remaining,
        dailyLimit: res.data.dailyLimit
      };
    } catch (err) {
      return { success: false, text: fnError(err, "L'assistant IA est momentanément indisponible. Réessayez.") };
    } finally {
      setIsAILoading(false);
    }
  };

  return (
    <AppContext.Provider value={{
      currentUser,
      isLoadingAuth,
      login,
      signup,
      requestPasswordReset,
      logout,
      resendEmailVerification,
      refreshEmailVerification,
      updateProfile,
      selectedCountry,
      setCountryCode,
      wallet,
      ledger,
      withdrawals,
      adminWithdrawals,
      requestWithdrawal,
      processWithdrawalAdmin,
      startActivationPayment,
      requestRetractionRefund,
      updateMonthlySpendingLimit,
      tasks,
      adminMissions,
      submissions,
      adminSubmissions,
      submitTaskProof,
      reviewSubmissionAdmin,
      createTaskAdmin,
      setMissionStatusAdmin,
      courses,
      userCertificates,
      enrollInCourse,
      submitCourseQuiz,
      runAITool,
      isAILoading,
      vcfResources,
      downloadVCFResource,
      posts,
      createPost,
      likePost,
      reportPost,
      tickets,
      createTicket,
      replyTicket,
      resolveTicketAdmin,
      affiliation: { stats: affiliationStats, commissions: affiliationCommissions, loading: affiliationLoading, error: affiliationError },
      refreshAffiliation,
      notifications,
      markNotificationAsRead,
      markAllNotificationsRead,
      auditLogs,
      riskAlerts,
      adminUsers,
      adminRefunds,
      setUserStatusAdmin,
      setUserRoleAdmin,
      processRefundAdmin,
      ethicalIndicators
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
