export const PROVIDER_CATEGORIES = [
  "hospital",
  "clinic",
  "specialist-center",
  "diagnostic-center",
  "pharmacy",
  "telemedicine",
] as const;

export type ProviderCategory = (typeof PROVIDER_CATEGORIES)[number];
