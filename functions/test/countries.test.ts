import {describe, expect, it} from "vitest";
import {
  assertProviderServesCountry, buildCountryDoc, PROVIDER_COUNTRIES,
  WEST_AFRICA_CATALOG,
} from "../src/domain/countries";
import {normalizePhone} from "../src/domain/phone";
import {generateReferralCode, normalizeReferralCode} from "../src/domain/referral";
import {OPERATORS} from "../src/domain/types";

const by = (code: string) => WEST_AFRICA_CATALOG.find((c) => c.code === code)!;

describe("catalogue des pays d'Afrique de l'Ouest", () => {
  it("n'a que des entrées cohérentes", () => {
    const codes = WEST_AFRICA_CATALOG.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of WEST_AFRICA_CATALOG) {
      expect(c.currency).toBe("XOF");
      expect(c.phonePrefix).toMatch(/^\d{3}$/);
      expect(c.operators.length).toBeGreaterThan(0);
      for (const op of c.operators) expect(OPERATORS).toContain(op);
      expect(c.name.fr && c.name.en).toBeTruthy();
    }
  });
  it("chaque pays est servi par au moins une passerelle", () => {
    for (const c of WEST_AFRICA_CATALOG) {
      expect(Object.values(PROVIDER_COUNTRIES)
        .some((list) => list.includes(c.code))).toBe(true);
    }
  });
  it("le document créé pour un pays fermé reste fermé", () => {
    expect(buildCountryDoc(by("SN"), false).enabled).toBe(false);
    expect(buildCountryDoc(by("SN"), false).withdrawal.operators)
      .toEqual(["wave", "orange_money"]);
  });
});

describe("numéros par pays", () => {
  const ok = (code: string, raw: string) => normalizePhone(raw, by(code));
  it("accepte les formats nationaux et internationaux", () => {
    expect(ok("CI", "07 07 07 07 07")).toBe("2250707070707");
    expect(ok("SN", "77 123 45 67")).toBe("221771234567");
    expect(ok("ML", "+223 70 12 34 56")).toBe("22370123456");
    expect(ok("BF", "0022670123456")).toBe("22670123456");
    expect(ok("TG", "90 12 34 56")).toBe("22890123456");
    expect(ok("BJ", "01 97 00 00 00")).toBe("2290197000000");
  });
  it("refuse un numéro béninois à 8 chiffres (ancien format)", () => {
    expect(() => ok("BJ", "97 00 00 00")).toThrow(/invalide/);
  });
  it("refuse une mauvaise longueur", () => {
    expect(() => ok("SN", "77 123 45")).toThrow();
    expect(() => ok("ML", "70 12 34 56 78")).toThrow();
  });
});

describe("passerelles par pays", () => {
  it("Wave ne sert pas le Bénin ni le Togo", () => {
    expect(() => assertProviderServesCountry("wave", "BJ")).toThrow(/pays/);
    expect(() => assertProviderServesCountry("wave", "TG")).toThrow();
    expect(() => assertProviderServesCountry("wave", "SN")).not.toThrow();
  });
  it("CinetPay sert les six pays, pas le Niger", () => {
    for (const c of ["CI", "SN", "ML", "BF", "BJ", "TG"]) {
      expect(() => assertProviderServesCountry("cinetpay", c)).not.toThrow();
    }
    expect(() => assertProviderServesCountry("cinetpay", "NE")).toThrow();
  });
});

describe("codes de parrainage", () => {
  it("génère AH-XX-… et accepte les anciens GAF-XX-…", () => {
    const code = generateReferralCode("sn");
    expect(code).toMatch(/^AH-SN-[A-Z0-9]{6}$/);
    expect(normalizeReferralCode(code.toLowerCase())).toBe(code);
    expect(normalizeReferralCode("GAF-CI-7K3M9Q")).toBe("GAF-CI-7K3M9Q");
    expect(normalizeReferralCode("XYZ-CI-7K3M9Q")).toBeNull();
  });
});
