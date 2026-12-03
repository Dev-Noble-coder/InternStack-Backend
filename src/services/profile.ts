type ChecklistRule = {
  key: string;
  label: string;
  isDone: (profile: any) => boolean;
};

const checklistRules: ChecklistRule[] = [
  { key: "cv", label: "Upload your CV", isDone: (profile) => Boolean(profile.cv?.url) },
  { key: "institution", label: "Add your institution", isDone: (profile) => Boolean(profile.institution) },
  { key: "matricNumber", label: "Add your matric number", isDone: (profile) => Boolean(profile.matricNumber) },
  { key: "department", label: "Add your department", isDone: (profile) => Boolean(profile.department) },
  { key: "level", label: "Select your level", isDone: (profile) => Boolean(profile.level) },
  { key: "skills", label: "Add at least 5 skills", isDone: (profile) => Array.isArray(profile.skills) && profile.skills.length >= 5 },
  { key: "preferredLocations", label: "Add preferred locations", isDone: (profile) => Array.isArray(profile.preferredLocations) && profile.preferredLocations.length > 0 },
  { key: "internshipStartPeriod", label: "Set your internship start date", isDone: (profile) => Boolean(profile.internshipStartPeriod) },
  { key: "internshipEndPeriod", label: "Set your internship end date", isDone: (profile) => Boolean(profile.internshipEndPeriod) },
  { key: "internshipType", label: "Choose your internship type", isDone: (profile) => Boolean(profile.internshipType) },
  { key: "faculty", label: "Add your faculty", isDone: (profile) => Boolean(profile.faculty) },
  { key: "phone", label: "Add your phone number", isDone: (profile) => Boolean(profile.phone) },
  { key: "address", label: "Add your address", isDone: (profile) => Boolean(profile.address) },
  { key: "bio", label: "Write a short bio", isDone: (profile) => Boolean(profile.bio) },
  { key: "profilePictureUrl", label: "Add a profile picture", isDone: (profile) => Boolean(profile.profilePictureUrl) },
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
