import {CountryConfig, Operator} from "./types";
import {DEFAULT_WITHDRAWAL} from "./defaults";
import {PaymentProviderId} from "./payment";
import {DomainError} from "./errors";

/**
 * Pays d'Afrique de l'Ouest servis par la pile de paiement actuelle
 * (CinetPay et Wave direct), tous en franc CFA (XOF) : mêmes prix, mêmes
 * plafonds, mêmes missions. Un pays n'est PAS ouvert par défaut : l'ouverture
 * suppose une validation juridique locale (section 38) et se fait depuis la
 * console. Les opérateurs listés sont ceux de la liste autorisée (Wave, Orange
 * Money, MTN MoMo, Moov Money) réellement présents dans le pays.
 */
export interface CountryCatalogEntry {
  code: string;
  name: {fr: string; en: string};
  currency: "XOF";
  /** Indicatif sans « + ». */
  phonePrefix: string;
  /** Longueurs du numéro national (le préfixe « 01 » béninois compte). */
  nationalLengths: number[];
  operators: Operator[];
}

export const WEST_AFRICA_CATALOG: CountryCatalogEntry[] = [
  {code: "CI", name: {fr: "Côte d'Ivoire", en: "Côte d'Ivoire"},
    currency: "XOF", phonePrefix: "225", nationalLengths: [10],
    operators: ["wave", "orange_money", "mtn_momo", "moov_money"]},
  {code: "SN", name: {fr: "Sénégal", en: "Senegal"},
    currency: "XOF", phonePrefix: "221", nationalLengths: [9],
    operators: ["wave", "orange_money"]},
  {code: "ML", name: {fr: "Mali", en: "Mali"},
    currency: "XOF", phonePrefix: "223", nationalLengths: [8],
    operators: ["wave", "orange_money", "moov_money"]},
  {code: "BF", name: {fr: "Burkina Faso", en: "Burkina Faso"},
    currency: "XOF", phonePrefix: "226", nationalLengths: [8],
    operators: ["wave", "orange_money", "moov_money"]},
  {code: "BJ", name: {fr: "Bénin", en: "Benin"},
    currency: "XOF", phonePrefix: "229", nationalLengths: [10],
    operators: ["mtn_momo", "moov_money"]},
  {code: "TG", name: {fr: "Togo", en: "Togo"},
    currency: "XOF", phonePrefix: "228", nationalLengths: [8],
    operators: ["moov_money"]},
];

/** Pays réellement servis par chaque passerelle (collecte des paiements). */
export const PROVIDER_COUNTRIES: Record<PaymentProviderId, string[]> = {
  cinetpay: ["CI", "SN", "ML", "BF", "BJ", "TG"],
  wave: ["CI", "SN", "ML", "BF"],
};

/**
 * Refuse un paiement si la passerelle active ne sert pas le pays du membre.
 * @param {PaymentProviderId} provider Passerelle active.
 * @param {string} countryCode Pays du membre.
 */
export function assertProviderServesCountry(provider: PaymentProviderId,
  countryCode: string): void {
  if (!PROVIDER_COUNTRIES[provider]?.includes(countryCode.toUpperCase())) {
    throw new DomainError("provider_country_unsupported",
      "Le paiement en ligne n'est pas encore disponible dans votre pays.");
  }
}

/**
 * Document `countries/{code}` d'une entrée du catalogue.
 * @param {CountryCatalogEntry} e Entrée.
 * @param {boolean} enabled Pays ouvert ou non.
 * @return {CountryConfig} Document prêt à écrire.
 */
export function buildCountryDoc(e: CountryCatalogEntry, enabled: boolean):
  CountryConfig {
  return {
    code: e.code, name: e.name, enabled, currency: e.currency,
    phonePrefix: e.phonePrefix, nationalLengths: e.nationalLengths,
    withdrawal: {
      minAmount: DEFAULT_WITHDRAWAL.minAmount,
      maxAmount: DEFAULT_WITHDRAWAL.maxAmount,
      feeBps: DEFAULT_WITHDRAWAL.feeBps,
      operators: e.operators,
    },
  };
}
