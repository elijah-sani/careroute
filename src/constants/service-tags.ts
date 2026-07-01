export const SERVICE_TAGS = [
  "womens_health",
  "hypertension_screening",
  "paediatrics",
  "dental",
  "general_consultation",
  "laboratory_testing",
  "emergency_care",
  "pharmacy_dispensing",
  "antenatal_care",
  "diabetes_management",
] as const;

export type ServiceTag = (typeof SERVICE_TAGS)[number];
