import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { COUNTRIES_CONFIG } from '../data/initialData';
import { COUNTRY_META, OPERATOR_LABEL, isCountryCode } from '../data/countryMeta';
import { CountryConfig } from '../types';

/** Pays tels que configurés côté serveur (collection `countries`, lecture publique). */
export interface LiveCountry extends CountryConfig {
  enabled: boolean;
  maxWithdrawal: number | null;
  nationalLengths: number[];
  loaded: boolean;
}

// Repli tant que la lecture n'a pas abouti : seul le marché fondateur est proposé.
const FALLBACK: LiveCountry[] = [{ ...COUNTRIES_CONFIG.CI, enabled: true, maxWithdrawal: null, nationalLengths: [10], loaded: false }];

let current: LiveCountry[] = FALLBACK;
const subscribers = new Set<(c: LiveCountry[]) => void>();
let started = false;

function start() {
  if (started) return;
  started = true;
  onSnapshot(
    collection(db, 'countries'),
    (snap) => {
      const list: LiveCountry[] = [];
      snap.forEach((d) => {
        const x = d.data() as any;
        if (!isCountryCode(d.id) || !x?.withdrawal) return;
        list.push({
          code: d.id,
          name: x.name?.fr || COUNTRY_META[d.id].name.fr,
          currency: x.currency || 'XOF',
          phonePrefix: `+${x.phonePrefix}`,
          minWithdrawal: x.withdrawal.minAmount,
          withdrawalFeePercent: x.withdrawal.feeBps / 100,
          operators: (x.withdrawal.operators || []).map((k: string) => OPERATOR_LABEL[k] ?? k),
          enabled: x.enabled === true,
          maxWithdrawal: x.withdrawal.maxAmount ?? null,
          nationalLengths: x.nationalLengths || [],
          loaded: true,
        });
      });
      if (list.length === 0) return;
      current = list;
      subscribers.forEach((fn) => fn(current));
    },
    () => { /* repli : Côte d'Ivoire seule */ }
  );
}

export function useCountries(): { all: LiveCountry[]; open: LiveCountry[]; loaded: boolean } {
  const [list, setList] = useState(current);
  useEffect(() => {
    start();
    subscribers.add(setList);
    setList(current);
    return () => { subscribers.delete(setList); };
  }, []);
  return { all: list, open: list.filter((c) => c.enabled), loaded: list.some((c) => c.loaded) };
}
