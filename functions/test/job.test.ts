import {describe, expect, it} from "vitest";
import {
  asksCandidateToPay, canManageJobs, isJobVisibleTo, validateJobInput,
} from "../src/domain/job";

const valid = {
  title: "Assistant(e) commercial(e)", company: "Société Exemple SARL",
  sector: "Commerce", contract: "cdd", city: "Abidjan", remote: false,
  countries: ["CI"],
  description: "Vous accompagnez l'équipe commerciale dans le suivi des clients.",
  requirements: ["Bac+2 minimum", "Bonne expression orale"],
  applyType: "email", applyValue: "RH@exemple.ci",
  verificationNote: "Appel à l'employeur le 20/11, offre confirmée.",
  status: "published",
};

describe("validateJobInput", () => {
  it("accepte une offre valide et normalise l'e-mail", () => {
    const j = validateJobInput(valid);
    expect(j.applyValue).toBe("rh@exemple.ci");
    expect(j.countries).toEqual(["CI"]);
  });
  it("exige une note de vérification", () => {
    expect(() => validateJobInput({...valid, verificationNote: "ok"}))
      .toThrow(/vérification/);
  });
  it("refuse un contact invalide", () => {
    expect(() => validateJobInput({...valid, applyValue: "pas-un-mail"}))
      .toThrow(/e-mail/);
    expect(() => validateJobInput({...valid, applyType: "url",
      applyValue: "http://x.ci"})).toThrow(/https/);
    expect(validateJobInput({...valid, applyType: "phone",
      applyValue: "+225 07 00 00 00 00"}).applyType).toBe("phone");
  });
  it("refuse une offre qui demande de payer", () => {
    expect(() => validateJobInput({...valid,
      description: "Poste à pourvoir. Frais de dossier de 15 000 FCFA à verser avant l'entretien."}))
      .toThrow(/paiement/);
    expect(asksCandidateToPay("Une caution obligatoire est exigée")).toBe(true);
    expect(asksCandidateToPay("Salaire à négocier selon profil")).toBe(false);
  });
  it("contrôle pays, contrat et date limite", () => {
    expect(() => validateJobInput({...valid, countries: ["ci"]})).toThrow();
    expect(() => validateJobInput({...valid, contract: "bénévole"})).toThrow();
    expect(() => validateJobInput({...valid, deadline: "31/12/2026"})).toThrow();
    expect(validateJobInput({...valid, deadline: "2026-12-31"}).deadline)
      .toBe("2026-12-31");
  });
});

describe("isJobVisibleTo", () => {
  const now = new Date("2026-11-20T10:00:00Z");
  const job = {status: "published" as const, countries: ["CI", "SN"],
    deadline: "2026-12-01"};
  it("visible : publiée, bon pays, avant la date limite", () => {
    expect(isJobVisibleTo(job, "ci", now)).toBe(true);
  });
  it("masquée : brouillon, autre pays, expirée", () => {
    expect(isJobVisibleTo({...job, status: "draft"}, "CI", now)).toBe(false);
    expect(isJobVisibleTo(job, "ML", now)).toBe(false);
    expect(isJobVisibleTo({...job, deadline: "2026-11-19"}, "CI", now))
      .toBe(false);
    expect(isJobVisibleTo({...job, deadline: undefined}, "SN", now)).toBe(true);
  });
  it("rôles de gestion", () => {
    expect(canManageJobs("content_manager")).toBe(true);
    expect(canManageJobs("moderator")).toBe(false);
  });
});
