type ChecklistRule = {
  key: string;
  label: string;
  isDone: (profile: any) => boolean;
};

const checklistRules: ChecklistRule[] = [
  { key: "cv", label: "Upload your CV", isDone: (profile) => Boolean(profile.cv?.url) },
  { key: "institution", label: "Add your institution", isDone: (profile) => Boolean(profile.institution) },
  { key: "matricNumber", label: "Add your matric number", isDone: (profile) => Boolean(profile.matricNumber) },
  { key: "departmentAndLevel", label: "Add your department and level", isDone: (profile) => Boolean(profile.department && profile.level) },
  { key: "skills", label: "Add at least 5 skills", isDone: (profile) => Array.isArray(profile.skills) && profile.skills.length >= 5 },
  { key: "preferredLocations", label: "Add preferred locations", isDone: (profile) => Array.isArray(profile.preferredLocations) && profile.preferredLocations.length > 0 },
  { key: "internshipPeriod", label: "Set your internship period", isDone: (profile) => Boolean(profile.internshipStartPeriod && profile.internshipEndPeriod) },
];

export function buildProfileChecklist(profile: any) {
  return checklistRules.map(({ key, label, isDone }) => ({
    key,
    label,
    done: isDone(profile),
  }));
}

export function calculateCompletion(profile: any) {
  const checklist = buildProfileChecklist(profile);
  const completionPercentage = Math.round(
    (checklist.filter((item) => item.done).length / checklist.length) * 100,
  );
  return {
    completionPercentage,
    isReadyToApply: Boolean(
      profile.institution && profile.matricNumber && profile.cv?.url,
    ),
  };
}
