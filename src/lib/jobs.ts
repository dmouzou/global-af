import { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db, listJobsCallable, MemberJobDTO } from './firebase';

export type { MemberJobDTO as MemberJob } from './firebase';

export const CONTRACT_LABEL: Record<string, string> = {
  cdi: 'CDI', cdd: 'CDD', stage: 'Stage', alternance: 'Alternance', freelance: 'Freelance', temps_partiel: 'Temps partiel',
};
export const CONTRACTS = Object.keys(CONTRACT_LABEL);

export const APPLY_LABEL: Record<string, string> = { email: 'Par e-mail', url: 'Via un lien https', phone: 'Par téléphone' };

export const REPORT_REASONS: { id: string; label: string }[] = [
  { id: 'payment_requested', label: 'Il demande de payer pour candidater' },
  { id: 'fake_employer', label: "L'employeur semble fictif" },
  { id: 'expired', label: "L'offre est expirée" },
  { id: 'other', label: 'Autre motif' },
];
export const REPORT_REASON_LABEL: Record<string, string> = Object.fromEntries(REPORT_REASONS.map(r => [r.id, r.label]));

/** Message lisible à partir d'une erreur de fonction (même logique que le reste de l'app). */
export const callError = (err: unknown, fallback: string): string => {
  const e = err as { message?: string; code?: string };
  if (e?.code === 'functions/unauthenticated') return 'Connexion requise.';
  if (e?.code === 'functions/resource-exhausted') return 'Trop de demandes. Réessayez plus tard.';
  if (e?.message && e.message !== 'internal' && e.message !== 'INTERNAL') return e.message;
  return fallback;
};

const todayIso = () => new Date().toISOString().slice(0, 10);
export const isExpired = (deadline?: string | null) => !!deadline && deadline < todayIso();

export const deadlineLabel = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};

const ms = (v: any): number => (v && typeof v.toMillis === 'function' ? v.toMillis() : 0);

/* ------------------------------------------------------------------ */
/* Aperçu public : anonyme (ni employeur, ni contact, ni description). */
/* ------------------------------------------------------------------ */
export interface JobPreview {
  id: string; title: string; sector: string; contract: string; city: string; remote: boolean;
  countries: string[]; deadline: string | null; publishedAtMs: number;
}

export function usePublicJobs() {
  const [jobs, setJobs] = useState<JobPreview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    getDocs(query(collection(db, 'jobsPreview'), orderBy('publishedAt', 'desc'), limit(100)))
      .then(snap => {
        if (!alive) return;
        setJobs(snap.docs
          .map(d => {
            const x = d.data() as any;
            return {
              id: d.id, title: x.title ?? '', sector: x.sector ?? '', contract: x.contract ?? '', city: x.city ?? '',
              remote: x.remote === true, countries: Array.isArray(x.countries) ? x.countries : [],
              deadline: x.deadline ?? null, publishedAtMs: ms(x.publishedAt),
            } as JobPreview;
          })
          .filter(j => !isExpired(j.deadline)));
        setLoading(false);
      })
      .catch(err => { console.warn("Lecture de l'aperçu des offres refusée:", err?.code); if (alive) { setError(true); setLoading(false); } });
    return () => { alive = false; };
  }, []);

  return { jobs, loading, error };
}

/* ------------------------------------------------------------------ */
/* Membre : liste complète via la fonction serveur (Pass actif requis). */
/* ------------------------------------------------------------------ */
export function useMemberJobs(enabled: boolean) {
  const [jobs, setJobs] = useState<MemberJobDTO[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick(t => t + 1), []);

  useEffect(() => {
    if (!enabled) { setJobs([]); setLoading(false); setError(null); return; }
    let alive = true;
    setLoading(true); setError(null);
    listJobsCallable({})
      .then(res => { if (alive) { setJobs(res.data.jobs); setLoading(false); } })
      .catch(err => { if (alive) { setError(callError(err, 'Impossible de charger les offres pour le moment.')); setLoading(false); } });
    return () => { alive = false; };
  }, [enabled, tick]);

  return { jobs, loading, error, reload };
}

/* ------------------------------------------------------------------ */
/* Console : toutes les offres, brouillons compris (lecture « contenu »). */
/* ------------------------------------------------------------------ */
export type JobStatus = 'draft' | 'published' | 'closed';

export interface AdminJob {
  id: string; title: string; company: string; sector: string; contract: string; city: string; remote: boolean;
  countries: string[]; description: string; requirements: string[]; salaryNote: string; applyType: 'email' | 'url' | 'phone';
  applyValue: string; deadline: string; verificationNote: string; status: JobStatus; reportCount: number; needsReview: boolean;
  updatedAtMs: number;
}

const STATUS_ORDER: Record<JobStatus, number> = { published: 0, draft: 1, closed: 2 };

export function useAdminJobs() {
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'jobs'), limit(300)),
      snap => {
        const list = snap.docs.map(d => {
          const x = d.data() as any;
          return {
            id: d.id, title: x.title ?? '', company: x.company ?? '', sector: x.sector ?? '', contract: x.contract ?? 'cdi',
            city: x.city ?? '', remote: x.remote === true, countries: Array.isArray(x.countries) ? x.countries : [],
            description: x.description ?? '', requirements: Array.isArray(x.requirements) ? x.requirements : [],
            salaryNote: x.salaryNote ?? '', applyType: x.applyType ?? 'email', applyValue: x.applyValue ?? '',
            deadline: x.deadline ?? '', verificationNote: x.verificationNote ?? '', status: (x.status ?? 'draft') as JobStatus,
            reportCount: typeof x.reportCount === 'number' ? x.reportCount : 0, needsReview: x.needsReview === true,
            updatedAtMs: Math.max(ms(x.updatedAt), ms(x.createdAt)),
          } as AdminJob;
        });
        list.sort((a, b) => Number(b.needsReview) - Number(a.needsReview)
          || STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.updatedAtMs - a.updatedAtMs);
        setJobs(list); setLoading(false); setError(false);
      },
      err => { console.warn('Lecture admin des offres refusée:', err.code); setError(true); setLoading(false); }
    );
    return unsub;
  }, []);

  return { jobs, loading, error };
}

export interface JobReportRow { id: string; reason: string; comment: string | null; createdAtMs: number }

/** Signalements d'une offre (lecture « contenu » ; chargés à la demande). */
export function useJobReports(jobId: string | null) {
  const [rows, setRows] = useState<JobReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!jobId) { setRows([]); return; }
    let alive = true;
    setLoading(true); setError(false);
    getDocs(query(collection(db, 'jobReports'), where('jobId', '==', jobId), limit(50)))
      .then(snap => {
        if (!alive) return;
        setRows(snap.docs
          .map(d => { const x = d.data() as any; return { id: d.id, reason: x.reason ?? 'other', comment: x.comment ?? null, createdAtMs: ms(x.createdAt) }; })
          .sort((a, b) => b.createdAtMs - a.createdAtMs));
        setLoading(false);
      })
      .catch(() => { if (alive) { setError(true); setLoading(false); } });
    return () => { alive = false; };
  }, [jobId]);

  return { rows, loading, error };
}
