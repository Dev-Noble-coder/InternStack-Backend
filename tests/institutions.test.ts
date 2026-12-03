import { assertInstitutionSeedDatabase, assertVerifyDatabase } from "../scripts/lib/databaseGuard";
import { nigerianUniversities } from "../src/data/nigerianInstitutions";
import { normalizeInstitution } from "../src/services/institutions";
import { metricsBreakdownQuery } from "../src/validation";

describe("institution catalog foundations", () => {
  it("normalizes names and aliases consistently", () => {
    expect(normalizeInstitution("University of Lagos (UNILAG)")).toBe(
      "university of lagos unilag",
    );
    expect(normalizeInstitution("École & Technology")).toBe(
      "ecole and technology",
    );
  });

  it("keeps the supplied Nigerian university snapshot in the seed catalog", () => {
    expect(nigerianUniversities).toHaveLength(187);
    expect(nigerianUniversities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "University of Lagos", shortName: "UNILAG" }),
        expect.objectContaining({ name: "Ahmadu Bello University", shortName: "ABU" }),
      ]),
    );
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
