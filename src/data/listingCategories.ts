export type ListingCategorySeed = { key: string; label: string; order: number };

export const listingCategories: ListingCategorySeed[] = [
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
];
