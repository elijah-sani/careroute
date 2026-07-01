import type { ServiceTag } from "@/constants/service-tags";

export type UrgencyLevel = "low" | "medium" | "high" | "emergency";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface ProviderSummary {
  id: string;
  name: string;
  category: string;
  serviceTags: ServiceTag[];
  coordinates: Coordinates;
}

export interface AccessCodeSummary {
  id: string;
  code: string;
  expiresAt: string;
  status: "active" | "used" | "expired";
}
