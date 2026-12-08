export const CATEGORIES = [
  "Power tools",
  "Hand tools",
  "Garden",
  "Ladders",
  "Cleaning",
  "Kitchen",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CONDITIONS = ["New", "Good", "Fair", "Worn"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const LIMITS = { name: 80, description: 500 } as const;

export function isCategory(v: string): v is Category {
  return (CATEGORIES as readonly string[]).includes(v);
}
export function isCondition(v: string): v is Condition {
  return (CONDITIONS as readonly string[]).includes(v);
}
