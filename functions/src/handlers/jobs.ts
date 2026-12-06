import {FieldValue} from "firebase-admin/firestore";
import {CallableRequest, HttpsError, onCall} from "firebase-functions/v2/https";
import {db} from "../lib/db";
import {writeAudit} from "../lib/audit";
import {enforceRateLimit} from "../lib/rateLimit";
import {guard} from "../lib/errors";
import {asObject, optString, reqString} from "../lib/validate";
import {DomainError} from "../domain/errors";
import {accessStateFromDoc, resolveAccess} from "../domain/subscription";
import {Role, ROLES} from "../domain/types";
import {
  canManageJobs, isJobVisibleTo, JOB_STATUSES, JobInput, JobStatus,
  validateJobInput,
} from "../domain/job";

const jobRef = (id: string) => db.collection("jobs").doc(id);
const previewRef = (id: string) => db.collection("jobsPreview").doc(id);

function roleOf(request: CallableRequest): Role {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Connexion requise.");
  }
  const role = request.auth.token.role as Role | undefined;
  return role && ROLES.includes(role) ? role : "member";
}

/** Aperçu public et anonyme : ni employeur, ni contact, ni description. */
function previewOf(j: JobInput) {
  return {
    title: j.title, sector: j.sector, contract: j.contract, city: j.city,
    remote: j.remote, countries: j.countries, deadline: j.deadline ?? null,
    publishedAt: FieldValue.serverTimestamp(),
  };
}

/**
 * Création / modification d'une offre (équipe contenu, administration).
 * Publier exige la validation complète, dont la note de vérification.
 * L'aperçu public est synchronisé : présent seulement si l'offre est publiée.
 */
export const adminSaveJob = onCall(async (request: CallableRequest) => {
  return guard(async () => {
    const role = roleOf(request);
    if (!canManageJobs(role)) {
      throw new HttpsError("permission-denied", "Action non autorisée.");
    }
    const actorUid = request.auth!.uid;
    const data = asObject(request.data);
    const job = validateJobInput(data.job);
    const existingId = optString(data, "jobId", 128);
    const ref = existingId ? jobRef(existingId) : db.collection("jobs").doc();

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (existingId && !snap.exists) {
        throw new DomainError("not_found", "Offre introuvable.");
      }
      const wasPublished = snap.exists && snap.data()?.status === "published";
      if (snap.exists) {
        tx.update(ref, {
          ...job, updatedAt: FieldValue.serverTimestamp(),
          ...(job.status === "published" && !wasPublished ?
            {publishedAt: FieldValue.serverTimestamp()} : {}),
        });
      } else {
        tx.create(ref, {
          ...job, reportCount: 0, needsReview: false, createdBy: actorUid,
          createdAt: FieldValue.serverTimestamp(),
          ...(job.status === "published" ?
            {publishedAt: FieldValue.serverTimestamp()} : {}),
        });
      }
      if (job.status === "published") {
        tx.set(previewRef(ref.id), previewOf(job));
      } else {
        tx.delete(previewRef(ref.id));
      }
      await writeAudit({
        actorUid, actorRole: role,
        action: snap.exists ? "job.updated" : "job.created",
        target: ref.id, rule: "section 10",
        details: {status: job.status, company: job.company},
      }, tx);
      return {jobId: ref.id, status: job.status};
    });
  });
});

/** Publication, clôture ou retour en brouillon d'une offre. */
export const adminSetJobStatus = onCall(async (request: CallableRequest) => {
  return guard(async () => {
    const role = roleOf(request);
    if (!canManageJobs(role)) {
      throw new HttpsError("permission-denied", "Action non autorisée.");
    }
    const data = asObject(request.data);
    const jobId = reqString(data, "jobId", 128);
    const status = reqString(data, "status", 20) as JobStatus;
    if (!JOB_STATUSES.includes(status)) {
      throw new DomainError("invalid_job", "Statut invalide.");
    }
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(jobRef(jobId));
      if (!snap.exists) {
        throw new DomainError("not_found", "Offre introuvable.");
      }
      const cur = snap.data() as JobInput;
      tx.update(jobRef(jobId), {
        status, updatedAt: FieldValue.serverTimestamp(),
        ...(status === "published" ?
          {publishedAt: FieldValue.serverTimestamp(), needsReview: false} : {}),
      });
      if (status === "published") {
        tx.set(previewRef(jobId), previewOf({...cur, status}));
      } else {
        tx.delete(previewRef(jobId));
      }
      await writeAudit({
        actorUid: request.auth!.uid, actorRole: role, action: "job.status",
        target: jobId, rule: "section 10",
        details: {from: cur.status, to: status},
      }, tx);
      return {jobId, status};
    });
  });
});

/**
 * Liste des offres pour un membre : réservée aux comptes ayant un Pass actif
 * (le navigateur ne peut pas lire la collection `jobs` directement).
 */
export const listJobs = onCall(async (request: CallableRequest) => {
  return guard(async () => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Connexion requise.");
    }
    const uid = request.auth.uid;
    await enforceRateLimit("jobs_list", uid, 60, 3600);
    const uSnap = await db.collection("users").doc(uid).get();
    if (!uSnap.exists) {
      throw new DomainError("user_not_found", "Compte introuvable.");
    }
    const user = uSnap.data() as {
      status: string; country: string; entryPass?: boolean;
      subscriptionPlan?: string | null; subscriptionExpiresAt?: unknown;
    };
    if (user.status !== "active") {
      throw new DomainError("account_not_active",
        "Votre compte ne permet pas de consulter les offres.");
    }
    const now = new Date();
    if (!resolveAccess(accessStateFromDoc(user), now).isActivated) {
      throw new DomainError("activation_required",
        "Les offres d'emploi sont réservées aux membres ayant un Pass actif.");
    }
    const snap = await db.collection("jobs")
      .where("status", "==", "published").limit(300).get();
    const jobs = snap.docs
      .map((d) => ({id: d.id, ...(d.data() as Record<string, unknown>)}))
      .filter((j) => isJobVisibleTo(j as unknown as JobInput, user.country, now))
      .map((j) => {
        const x = j as Record<string, unknown> & {publishedAt?: {toMillis(): number}};
        return {
          id: x.id, title: x.title, company: x.company, sector: x.sector,
          contract: x.contract, city: x.city, remote: x.remote === true,
          description: x.description, requirements: x.requirements ?? [],
          salaryNote: x.salaryNote ?? null, applyType: x.applyType,
          applyValue: x.applyValue, deadline: x.deadline ?? null,
          verificationNote: x.verificationNote,
          publishedAtMs: x.publishedAt?.toMillis ? x.publishedAt.toMillis() : 0,
        };
      })
      .sort((a, b) => b.publishedAtMs - a.publishedAtMs);
    return {jobs};
  });
});

const REPORT_REASONS =
  ["payment_requested", "fake_employer", "expired", "other"] as const;

/**
 * Signalement d'une offre par un membre. Trois signalements distincts mettent
 * l'offre « à revoir » dans la console (elle n'est pas masquée automatiquement,
 * pour éviter qu'un abus ne retire une offre légitime).
 */
export const reportJob = onCall(async (request: CallableRequest) => {
  return guard(async () => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Connexion requise.");
    }
    const uid = request.auth.uid;
    const data = asObject(request.data);
    const jobId = reqString(data, "jobId", 128);
    const reason = reqString(data, "reason", 30);
    if (!(REPORT_REASONS as readonly string[]).includes(reason)) {
      throw new DomainError("invalid_report", "Motif invalide.");
    }
    const comment = optString(data, "comment", 300);
    await enforceRateLimit("job_report", uid, 20, 3600);
    return db.runTransaction(async (tx) => {
      const [jSnap, uSnap, rSnap] = await Promise.all([
        tx.get(jobRef(jobId)),
        tx.get(db.collection("users").doc(uid)),
        tx.get(db.collection("jobReports").doc(`${jobId}_${uid}`)),
      ]);
      if (!jSnap.exists) {
        throw new DomainError("not_found", "Offre introuvable.");
      }
      const user = uSnap.data() as {
        entryPass?: boolean; subscriptionPlan?: string | null;
        subscriptionExpiresAt?: unknown;
      } | undefined;
      if (!user || !resolveAccess(accessStateFromDoc(user), new Date())
        .isActivated) {
        throw new DomainError("activation_required",
          "Réservé aux membres ayant un Pass actif.");
      }
      if (rSnap.exists) {
        throw new DomainError("already_reported",
          "Vous avez déjà signalé cette offre.");
      }
      const count = ((jSnap.data() as {reportCount?: number}).reportCount ??
        0) + 1;
      tx.create(db.collection("jobReports").doc(`${jobId}_${uid}`), {
        jobId, userId: uid, reason, comment: comment ?? null,
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(jobRef(jobId), {reportCount: count, needsReview: count >= 3});
      return {reported: true, reportCount: count};
    });
  });
});
