import {DomainError} from "./errors";
import {isIsoDate} from "./mission";

/**
 * Offres d'emploi publiées par l'équipe (aucun candidat ne paie pour postuler).
 * Une offre n'est publiable que vérifiée, avec une note de vérification.
 * Les coordonnées de candidature ne sont servies qu'aux membres ayant un Pass
 * actif (via une fonction serveur) ; le public ne voit qu'un aperçu anonyme.
 */
export const JOB_CONTRACTS =
  ["cdi", "cdd", "stage", "alternance", "freelance", "temps_partiel"] as const;
export type JobContract = typeof JOB_CONTRACTS[number];

export const JOB_STATUSES = ["draft", "published", "closed"] as const;
export type JobStatus = typeof JOB_STATUSES[number];

export const APPLY_TYPES = ["email", "url", "phone"] as const;
export type ApplyType = typeof APPLY_TYPES[number];

export interface JobInput {
  title: string;
  company: string;
  sector: string;
  contract: JobContract;
  city: string;
  remote: boolean;
  countries: string[];
  description: string;
  requirements: string[];
  /** Mention libre facultative (« à négocier », « selon profil »...). */
  salaryNote?: string;
  applyType: ApplyType;
  applyValue: string;
  /** Date limite (AAAA-MM-JJ) facultative. */
  deadline?: string;
  /** Comment l'offre a été vérifiée (obligatoire pour publier). */
  verificationNote: string;
  status: JobStatus;
}

/** Formulations typiques d'une arnaque à l'emploi : l'offre est refusée. */
const PAY_TO_APPLY = [
  /frais (?:de |d')?(?:dossier|inscription|candidature|formation|traitement|visa)/i,
  /(?:payer|verser|envoyer) (?:de l'argent|un montant|une somme|des frais)/i,
  /paiement (?:pr[ée]alable|obligatoire|avant)/i,
  /caution (?:obligatoire|exig[ée]e)/i,
  /(?:pay|send) (?:a )?(?:fee|money|deposit) (?:to|before)/i,
];

const oneOf = <T extends string>(list: readonly T[], v: unknown, label: string):
  T => {
  if (typeof v !== "string" || !(list as readonly string[]).includes(v)) {
    throw new DomainError("invalid_job", `${label} invalide.`);
  }
  return v as T;
};

function text(v: unknown, label: string, min: number, max: number): string {
  if (typeof v !== "string") {
    throw new DomainError("invalid_job", `${label} requis.`);
  }
  const t = v.trim();
  if (t.length < min || t.length > max) {
    throw new DomainError("invalid_job",
      `${label} : entre ${min} et ${max} caractères.`);
  }
  return t;
}

/** Détecte une demande de paiement au candidat. */
export function asksCandidateToPay(...parts: string[]): boolean {
  const all = parts.join("\n");
  return PAY_TO_APPLY.some((re) => re.test(all));
}

/**
 * Valide et normalise une offre saisie dans la console.
 * @param {unknown} raw Données brutes.
 * @return {JobInput} Offre normalisée.
 */
export function validateJobInput(raw: unknown): JobInput {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new DomainError("invalid_job", "Offre invalide.");
  }
  const r = raw as Record<string, unknown>;
  const status = oneOf(JOB_STATUSES, r.status, "Statut");
  const title = text(r.title, "Intitulé", 5, 120);
  const company = text(r.company, "Employeur", 2, 100);
  const sector = text(r.sector, "Secteur", 2, 60);
  const contract = oneOf(JOB_CONTRACTS, r.contract, "Contrat");
  const city = text(r.city, "Ville", 2, 80);
  const description = text(r.description, "Description", 30, 3000);

  if (!Array.isArray(r.countries) || r.countries.length < 1 ||
    r.countries.length > 20 ||
    !r.countries.every((c) => typeof c === "string" && /^[A-Z]{2}$/.test(c))) {
    throw new DomainError("invalid_job",
      "Pays invalides (codes à deux lettres majuscules).");
  }
  const countries = [...new Set(r.countries as string[])];

  const reqs = Array.isArray(r.requirements) ? r.requirements : [];
  if (reqs.length > 10) {
    throw new DomainError("invalid_job", "10 critères au maximum.");
  }
  const requirements = reqs.map((x, i) => text(x, `Critère ${i + 1}`, 2, 200));

  let salaryNote: string | undefined;
  if (r.salaryNote !== undefined && r.salaryNote !== null &&
    r.salaryNote !== "") {
    salaryNote = text(r.salaryNote, "Rémunération", 2, 80);
  }

  const applyType = oneOf(APPLY_TYPES, r.applyType, "Mode de candidature");
  let applyValue = text(r.applyValue, "Contact de candidature", 3, 300);
  if (applyType === "email") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(applyValue)) {
      throw new DomainError("invalid_job", "Adresse e-mail de candidature invalide.");
    }
    applyValue = applyValue.toLowerCase();
  } else if (applyType === "url") {
    let u: URL;
    try {
      u = new URL(applyValue);
    } catch {
      throw new DomainError("invalid_job", "Lien de candidature invalide.");
    }
    if (u.protocol !== "https:") {
      throw new DomainError("invalid_job",
        "Le lien de candidature doit commencer par https://.");
    }
  } else if (!/^\+?[0-9 ]{8,18}$/.test(applyValue)) {
    throw new DomainError("invalid_job", "Numéro de candidature invalide.");
  }

  let deadline: string | undefined;
  if (r.deadline !== undefined && r.deadline !== null && r.deadline !== "") {
    if (!isIsoDate(r.deadline)) {
      throw new DomainError("invalid_job", "Date limite invalide (AAAA-MM-JJ).");
    }
    deadline = r.deadline;
  }

  const verificationNote = text(r.verificationNote, "Note de vérification", 10, 300);
  if (asksCandidateToPay(title, description, ...requirements,
    salaryNote ?? "")) {
    throw new DomainError("pay_to_apply",
      "Une offre ne peut pas demander de paiement au candidat (frais de dossier, " +
      "caution, versement préalable). Refusez ou corrigez cette offre.");
  }
  return {
    title, company, sector, contract, city, remote: r.remote === true,
    countries, description, requirements, salaryNote, applyType, applyValue,
    deadline, verificationNote, status,
  };
}

export interface VisibleJob {
  status: JobStatus;
  countries: string[];
  deadline?: string;
}

/**
 * Une offre est-elle visible par un membre à cette date ?
 * @param {VisibleJob} j Offre.
 * @param {string} country Pays du membre.
 * @param {Date} now Instant courant.
 * @return {boolean} Visible ou non.
 */
export function isJobVisibleTo(j: VisibleJob, country: string, now: Date):
  boolean {
  if (j.status !== "published") return false;
  if (!j.countries.includes(country.toUpperCase())) return false;
  if (j.deadline && j.deadline < now.toISOString().slice(0, 10)) return false;
  return true;
}

/** Rôles autorisés à gérer les offres. */
export function canManageJobs(role: string): boolean {
  return ["content_manager", "admin", "super_admin"].includes(role);
}
