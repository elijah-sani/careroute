const directoryAreas = {
  jos: ["Jos", "Jos North", "Jos South", "Lamingo", "Rayfield", "Bukuru"],
  abuja: ["Abuja", "FCT", "Federal Capital Territory"],
  lagos: ["Lagos", "Ikeja", "Lekki", "Ikorodu", "Badagry", "Epe"],
  kano: ["Kano"],
} as const;

export type DirectoryArea = keyof typeof directoryAreas;

export function asDirectoryArea(value?: string): DirectoryArea | undefined {
  return value && Object.hasOwn(directoryAreas, value) ? value as DirectoryArea : undefined;
}

export function directoryAreaLabel(area: DirectoryArea): string {
  return directoryAreas[area][0];
}

export function matchesDirectoryArea(address: string, area: DirectoryArea): boolean {
  return directoryAreas[area].some(name => new RegExp(`\\b${name}\\b`, "i").test(address));
}

export function directorySearchText(value: unknown): string {
  return typeof value === "string" ? value.replace(/[^\p{L}\p{M}\p{N} .,'’()-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80) : "";
}

export function hospitalSearch(message: string): { area?: DirectoryArea; query?: string } | undefined {
  const value = message.trim().toLowerCase().replaceAll("’", "'");
  const hospital = /\b(?:hospital|hospitals|teaching hospital|juth|bhuth)\b/;
  const request = /\b(?:find|show|look(?:ing)? for|search|locate|list|any|where|which|nearest|closest|nearby|directions|recommend|need)\b|\bhospitals?\s+(?:in|near|around)\b/;
  if (!hospital.test(value) || !request.test(value) ||
      /\b(?:don't|do not|not looking for)\s+(?:want|need|find|show|a hospital|hospitals?)\b/.test(value)) return;
  const area = (Object.keys(directoryAreas) as DirectoryArea[]).find(key => matchesDirectoryArea(value, key));
  const facility = value.match(/\b(juth|bhuth)\b/)?.[1]?.toUpperCase();
  const place = !area && value.match(/\bhospitals?\s+(?:in|near|around)\s+([^?!.\n]+)/)?.[1]
    ?.replace(/\s+(?:please|for me|right now)\s*$/, "");
  const query = facility || (place && !/^(?:me|here|my location)$/.test(place.trim()) ? directorySearchText(place) : "");
  return query ? { area, query } : { area };
}

export function isHospitalCategory(category: string): boolean {
  return /\bhospital\b/i.test(category.replaceAll("_", " "));
}

export function matchProvider<T extends { category: string; address: string; services: string[] }>(
  provider: T, search: { emergency: boolean; hospitalOnly: boolean; area?: DirectoryArea; services: string[] },
): boolean {
  if (search.emergency) return provider.services.includes("emergency_care");
  if (search.area && !matchesDirectoryArea(provider.address, search.area)) return false;
  // An explicit hospital request should not inherit an unrelated earlier intake service.
  if (search.hospitalOnly) return isHospitalCategory(provider.category);
  return !search.services.length || search.services.some(tag => provider.services.includes(tag));
}

// Public source links are informational, never CareRoute-verified partners or live availability.
export const publicJosHospitals = [
  { name: "Jos University Teaching Hospital", aliases: "JUTH", address: "Lamingo, Jos North, Plateau State", source: "https://juth.gov.ng/brief-history/" },
  { name: "Bingham University Teaching Hospital", aliases: "BHUTH", address: "23 Zaria Bypass, Jos, Plateau State", source: "https://bhuth.org.ng/league/league-contact/" },
] as const;

export function matchesDirectoryText(query: string, fields: readonly string[]): boolean {
  const normalize = (value: string) => value.toLowerCase().replace(/[_-]+/g, " ");
  return normalize(query).trim().split(/\s+/).every(word => normalize(fields.join(" ")).includes(word));
}
