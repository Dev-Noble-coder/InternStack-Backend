import { assertInstitutionSeedDatabase, assertVerifyDatabase } from "../scripts/lib/databaseGuard";
import { normalizeInstitution } from "../src/services/institutions";
import { metricsBreakdownQuery } from "../src/validation";
import { UNIVERSITIES } from "../scripts/data/waitlist-institutions";
import { CANONICAL_INSTITUTIONS } from "../scripts/data/institutions-canonical";
import { listingCategories } from "../src/data/listingCategories";

function canonicalMatches(value: string) {
  const normalized = normalizeInstitution(value);
  return CANONICAL_INSTITUTIONS.filter((institution) =>
    [institution.name, ...institution.aliases].some(
      (candidate) => normalizeInstitution(candidate) === normalized,
    ),
  );
}

describe("institution catalog foundations", () => {
  it("normalizes names and aliases consistently", () => {
    expect(normalizeInstitution("University of Lagos (UNILAG)")).toBe(
      "university of lagos unilag",
    );
    expect(normalizeInstitution("École & Technology")).toBe(
      "ecole and technology",
    );
  });

  it("resolves every waitlist value to exactly one canonical institution", () => {
    expect(CANONICAL_INSTITUTIONS).toHaveLength(331);
    for (const value of UNIVERSITIES.filter((entry) => entry !== "Other")) {
      expect(canonicalMatches(value)).toHaveLength(1);
    }
  });

  it("does not map a normalized name or alias to multiple canonical institutions", () => {
    const owners = new Map<string, Set<string>>();
    for (const institution of CANONICAL_INSTITUTIONS) {
      for (const value of [institution.name, ...institution.aliases]) {
        const key = normalizeInstitution(value);
        const ownerSet = owners.get(key) ?? new Set<string>();
        ownerSet.add(institution.name);
        owners.set(key, ownerSet);
      }
    }
    const conflicts = [...owners.entries()].filter(([, ownerSet]) => ownerSet.size > 1);
    expect(conflicts).toEqual([]);
  });

  it("keeps campus-specific and renamed institution mappings explicit", () => {
    expect(canonicalMatches("Gateway ICT Polytechnic, Saapade")[0].name).toBe(
      "Gateway ICT Polytechnic, Saapade",
    );
    expect(canonicalMatches("Gateway ICT Polytechnic, Igbesa")[0].name).toBe(
      "Ogun State Institute of Technology, Igbesa",
    );
    for (const value of [
      "Sokoto State Polytechnic, Sokoto",
      "Polytechnic of Sokoto State, Sokoto",
      "Umaru Ali Shinkafi Polytechnic, Sokoto",
    ]) {
      expect(canonicalMatches(value)[0].name).toBe(
        "Umaru Ali Shinkafi Polytechnic, Sokoto",
      );
    }
    expect(canonicalMatches("Lagos State Polytechnic, Ikorodu")[0].name).toBe(
      "Lagos State University of Science and Technology, Ikorodu",
    );
  });

  it("contains the acronyms used by profile auto-match", () => {
    expect(canonicalMatches("UNILAG")[0].name).toBe("University of Lagos, Lagos");
    expect(canonicalMatches("OAU")[0].name).toBe("Obafemi Awolowo University, Ile-Ife");
  });

  it("preserves the waitlist export and the ordered listing taxonomy", () => {
    expect(UNIVERSITIES).toHaveLength(277);
    expect(UNIVERSITIES.at(-1)).toBe("Other");
    expect(new Set(UNIVERSITIES).size).toBe(UNIVERSITIES.length);
    expect(listingCategories.map(({ key, label, order }) => ({ key, label, order }))).toEqual([
      { key: "software-engineering", label: "Software engineering", order: 1 },
      { key: "data-analytics", label: "Data & analytics", order: 2 },
      { key: "product-ui-ux-design", label: "Product & UI/UX design", order: 3 },
      { key: "it-support-networking", label: "IT support & networking", order: 4 },
      { key: "cybersecurity", label: "Cybersecurity", order: 5 },
      { key: "cloud-devops", label: "Cloud & DevOps", order: 6 },
      { key: "electrical-electronics-engineering", label: "Electrical & electronics engineering", order: 7 },
      { key: "mechanical-manufacturing", label: "Mechanical & manufacturing", order: 8 },
      { key: "civil-construction", label: "Civil & construction", order: 9 },
      { key: "finance-accounting", label: "Finance & accounting", order: 10 },
      { key: "marketing-communications", label: "Marketing & communications", order: 11 },
      { key: "other", label: "Other", order: 12 },
    ]);
  });

  it("accepts only guarded verify databases for write scripts", () => {
    expect(assertVerifyDatabase("mongodb://localhost:27017/internstack_verify")).toBe(
      "internstack_verify",
    );
    expect(() => assertVerifyDatabase("mongodb://localhost:27017/internstack")).toThrow(
      /must end with "_verify"/,
    );
    expect(() => assertVerifyDatabase("mongodb://localhost:27017/prod")).toThrow();
    expect(() => assertInstitutionSeedDatabase("mongodb://localhost:27017/prod")).toThrow();
    expect(assertInstitutionSeedDatabase("mongodb://localhost:27017/prod", true)).toBe("prod");
  });

  it("defaults the breakdown query to institution and 30 days", () => {
    expect(metricsBreakdownQuery.parse({})).toEqual({ by: "institution", range: "30d" });
    expect(metricsBreakdownQuery.safeParse({ by: "unsupported" }).success).toBe(false);
  });
});
