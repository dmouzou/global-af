import { CountryCode } from '../types';

/**
 * Habillage d'affichage des pays (drapeau, exemple de numéro). Les règles qui
 * comptent (ouverture, retrait minimum, frais, opérateurs) viennent de la base
 * (collection `countries`) : voir lib/useCountries.ts.
 */
export interface CountryMeta {
  code: CountryCode;
  flag: string;
  name: { fr: string; en: string };
  /** Exemple de numéro national (champ de saisie). */
  phoneExample: string;
  /** Aide spécifique au pays, affichée sous le champ du numéro. */
  phoneHint?: string;
}

export const COUNTRY_META: Record<CountryCode, CountryMeta> = {
  CI: { code: 'CI', flag: '🇨🇮', name: { fr: "Côte d'Ivoire", en: "Côte d'Ivoire" }, phoneExample: '07 00 00 00 00' },
  SN: { code: 'SN', flag: '🇸🇳', name: { fr: 'Sénégal', en: 'Senegal' }, phoneExample: '77 000 00 00' },
  ML: { code: 'ML', flag: '🇲🇱', name: { fr: 'Mali', en: 'Mali' }, phoneExample: '70 00 00 00' },
  BF: { code: 'BF', flag: '🇧🇫', name: { fr: 'Burkina Faso', en: 'Burkina Faso' }, phoneExample: '70 00 00 00' },
  BJ: { code: 'BJ', flag: '🇧🇯', name: { fr: 'Bénin', en: 'Benin' }, phoneExample: '01 97 00 00 00', phoneHint: 'Depuis novembre 2024, les numéros béninois ont 10 chiffres et commencent par 01.' },
  TG: { code: 'TG', flag: '🇹🇬', name: { fr: 'Togo', en: 'Togo' }, phoneExample: '90 00 00 00' },
};

/** Opérateurs : clé serveur → nom affiché. */
export const OPERATOR_LABEL: Record<string, string> = {
  wave: 'Wave', orange_money: 'Orange Money', mtn_momo: 'MTN MoMo', moov_money: 'Moov Money',
};

export const isCountryCode = (c: string): c is CountryCode => c in COUNTRY_META;
