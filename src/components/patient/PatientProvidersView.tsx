"use client";

import { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Phone, ShieldAlert, Search } from "lucide-react";
import dynamic from "next/dynamic";

import { matchesDirectoryText, publicJosHospitals } from "@/lib/provider-directory";
import { cn } from "@/lib/utils";

// Dynamically import Leaflet Map to prevent SSR "window is not defined" error
const PatientProvidersMap = dynamic(
  () => import("./PatientProvidersMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-cr-sand-light text-cr-ink-muted">
        Loading map layer...
      </div>
    ),
  }
);

export interface ProviderResultItem {
  id: string;
  name: string;
  category: string;
  address: string;
  services: string[];
  phone: string | null;
  whatsapp: string | null;
  isOpen: boolean;
  latitude: number;
  longitude: number;
}

// Distance helper
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // radius of Earth in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Default Jos coordinate fallbacks
const DEFAULT_COORDS = { lat: 9.8965, lng: 8.8583 };

// Open native maps app with directions to a provider coordinate
function openDirections(lat: number, lng: number) {
  const isIOS =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod/.test(navigator.userAgent);
  const url = isIOS
    ? `https://maps.apple.com/?daddr=${lat},${lng}`
    : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M12.012 2c-5.506 0-9.989 4.478-9.99 9.984a9.96 9.96 0 0 0 1.333 4.966L2 22l5.233-1.372a9.948 9.948 0 0 0 4.775 1.22c5.507 0 9.991-4.478 9.992-9.986 0-2.67-1.037-5.18-2.92-7.062A9.92 9.92 0 0 0 12.012 2zm5.795 13.987c-.242.677-1.4 1.258-1.921 1.312-.477.05-1.1.25-3.179-.61-2.128-.88-3.488-3.036-3.593-3.179-.105-.145-.852-1.135-.852-2.164 0-1.03.537-1.536.726-1.726.19-.19.412-.238.549-.238.136 0 .272.002.39.008.125.006.29-.047.456.353.17.41.583 1.424.633 1.528.05.105.083.226.012.366-.07.14-.105.24-.21.365-.105.125-.221.28-.316.38-.105.106-.217.22-.093.432.124.212.552.91 1.18 1.47.81.722 1.492.946 1.702 1.05.21.106.333.09.458-.053.125-.143.538-.626.682-.84.145-.213.29-.18.497-.105.207.075 1.313.62 1.538.732.227.113.377.169.433.266.056.096.056.557-.186 1.234z" />
    </svg>
  );
}

export function PatientProvidersView({
  sessionId,
  emergency,

  serviceTags,
  hospitalOnly = false,
  initialSearch = "",
  area,
  directoryError = false,
  providers,
}: {
  sessionId?: string;
  emergency: boolean;
  serviceTags: string[];
  hospitalOnly?: boolean;
  initialSearch?: string;
  area?: string;
  directoryError?: boolean;
  providers: ProviderResultItem[];
}) {
  const router = useRouter();
  const [patientCoords, setPatientCoords] = useState<typeof DEFAULT_COORDS | null>(null);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [showJosListings, setShowJosListings] = useState(false);

  const [locationStatus, setLocationStatus] = useState("");
  // Dynamic user location capture
  function requestLocation() {
    if (navigator.geolocation) {
      setLocationStatus("Finding your location…");
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocationStatus("Sorted by distance");
          setPatientCoords({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        () => {
          setLocationStatus("Location unavailable. Search by name, service or area.");
        },
        { timeout: 10000 }
      );
    } else setLocationStatus("Location is unavailable on this device.");
  }

  // Distance mapping memoization
  const distances = useMemo(() => {
    const distMap: Record<string, number> = {};
    if (!patientCoords) return distMap;
    providers.forEach((provider) => {
      distMap[provider.id] = calculateDistance(
        patientCoords.lat,
        patientCoords.lng,
        provider.latitude,
        provider.longitude
      );
    });
    return distMap;
  }, [providers, patientCoords]);

  // Sorting results by distance
  const sortedProviders = useMemo(() => {
    return [...providers].sort((a, b) => {
      const distA = distances[a.id] ?? 9999;
      const distB = distances[b.id] ?? 9999;
      return distA - distB;
    });
  }, [providers, distances]);

  // Filtering results by search query (name, category, services)
  const filteredProviders = useMemo(() => {
    return sortedProviders.filter(p =>
      matchesDirectoryText(searchQuery, [p.name, p.category, p.address, ...p.services]),
    );
  }, [sortedProviders, searchQuery]);

  const publicHospitals = hospitalOnly && (area === "Jos" || !area && (showJosListings || searchQuery.trim()))
    ? publicJosHospitals.filter(p => matchesDirectoryText(searchQuery, [p.name, p.aliases, p.address, "hospital"]))
    : [];
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    emergency ? "emergency department near me"
      : searchQuery.trim() ? `${/^(juth|bhuth)$/i.test(searchQuery.trim()) ? searchQuery.trim() : `hospitals ${searchQuery.trim()}`}, Nigeria`
        : area ? `hospitals in ${area}, Nigeria` : "hospitals near me",
  )}`;

  // Click on pin scrolls to card
  const handleSelectProvider = (id: string) => {
    setSelectedProviderId(id);
    const element = document.getElementById(`provider-card-${id}`);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  // Drag-to-expand bottom sheet handlers
  const dragStartY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (dragStartY.current === null) return;
    const delta = dragStartY.current - e.changedTouches[0].clientY;
    if (delta > 50) {
      setIsExpanded(true);
    } else if (delta < -50) {
      setIsExpanded(false);
    }
    dragStartY.current = null;
  };

  // Format header match text based on filtered providers
  const matchHeaderLabel = useMemo(() => {
    const count = filteredProviders.length;
    const singularPlural = count === 1 ? "provider" : "providers";
    if (serviceTags && serviceTags.length > 0) {
      const displayTags = serviceTags.map((t) => t.replace(/_/g, " ")).join(", ");
      return `${count} ${singularPlural} · ${displayTags}`;
    }
    if (hospitalOnly) return `${count} CareRoute ${count === 1 ? "hospital" : "hospitals"}${area ? ` in ${area}` : ""}`;
    return `${count} ${singularPlural} in the directory`;
  }, [filteredProviders, serviceTags, hospitalOnly, area]);

  return (
    <main className="fixed inset-0 h-[100dvh] w-screen overflow-hidden z-10 bg-cr-canvas">
      <h1 className="sr-only">{emergency ? "Emergency care directory" : hospitalOnly ? "Hospital directory" : "Provider directory"}</h1>
      {/* Real Map layer */}
      <div className="absolute inset-0 h-full w-full z-0">
        <PatientProvidersMap
          providers={filteredProviders}
          patientCoords={patientCoords}
          fallbackCenter={DEFAULT_COORDS}
          emergency={emergency}
          selectedProviderId={selectedProviderId}
          onSelectProvider={handleSelectProvider}
        />
      </div>

      <div className="absolute right-4 top-4 z-30 max-w-[70%] space-y-2">
        <div className="rounded-2xl bg-white p-1 text-right shadow">
          <button type="button" className="min-h-10 rounded-full px-3 text-sm" onClick={requestLocation}>Use my location</button>
          {locationStatus && <p role="status" className="max-w-48 px-2 text-xs">{locationStatus}</p>}
        </div>
        {emergency && (
          <div className="flex items-center gap-2 rounded-full border border-cr-coral bg-[#fff8f6] px-3 py-2 text-xs font-semibold text-cr-coral shadow-sm">
            <ShieldAlert className="size-4 shrink-0" />
            <span>Emergency care</span>
          </div>
        )}
      </div>
      {/* Floating round back button */}
      <Link
        href={sessionId ? `/?session_id=${sessionId}` : "/"}
        className="absolute left-4 top-4 z-30 flex size-11 items-center justify-center rounded-full border border-cr-sand-deep bg-cr-canvas text-cr-ink shadow-md hover:bg-cr-sand-light transition"
        aria-label="Go back"
      >
        <ChevronLeft className="size-5" />
      </Link>

      {/* Pull-up draggable bottom sheet */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={cn(
          "absolute inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg flex-col rounded-t-[28px] border border-cr-sand-deep bg-cr-canvas px-4 pb-6 pt-3 transition-all duration-300 ease-out shadow-lg",
          isExpanded ? "h-[95dvh]" : "h-[50dvh]"
        )}
      >
        {/* Drag handle pill */}
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          className="mx-auto mb-3 flex w-fit items-center justify-center cursor-pointer py-2"
          aria-label="Toggle sheet size"
        >
          <span className="h-1.5 w-16 rounded-full bg-cr-sand-deep" />
        </button>

        {/* Small header count line */}
        <div className="mb-3 text-center shrink-0">
          <p className="text-xs font-medium tracking-tight text-cr-ink-secondary font-cr-mono capitalize">
            {matchHeaderLabel}
          </p>
        </div>

        {!emergency && !hospitalOnly && (
          <Link href={{ pathname: "/providers", query: { session_id: sessionId, kind: "hospital" } }} className="mb-2 inline-flex min-h-9 w-fit items-center self-center rounded-full border border-cr-teal px-3 text-sm font-semibold text-cr-teal">
            Show hospitals only
          </Link>
        )}

        {/* Sticky Search bar on top of sheet */}
        <div className="mb-4 relative shrink-0">
          <input
            type="text"
            aria-label="Search providers by name, service or area"
            placeholder="Search by name, service or area"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setIsExpanded(true)}
            className="w-full h-11 pl-10 pr-4 rounded-full border border-cr-sand-deep bg-white text-base text-cr-ink placeholder-cr-ink-muted focus:outline-none sm:text-sm focus:ring-2 focus:ring-cr-teal/30 focus:border-cr-teal transition"
          />
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-cr-ink-muted" />
        </div>

        {/* Complete scrollable listings */}
        <div className="flex-1 overflow-y-auto space-y-2 pb-6 min-h-0">
          {filteredProviders.map((provider) => {
            const isSelected = selectedProviderId === provider.id;
            return (
              <div
                key={provider.id}
                id={`provider-card-${provider.id}`}
                className={cn(
                  "bg-white rounded-[16px] border-[0.5px] border-[#E9DCC9] p-4 transition-all duration-300 flex flex-col gap-3 cursor-pointer shadow-none",
                  isSelected ? "ring-2 ring-cr-teal/30 bg-cr-sand-light/40 border-cr-teal scale-[1.01]" : ""
                )}
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest("a") || target.closest("button")) {
                    return;
                  }
                  router.push(`/providers/${provider.id}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ""}`);
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-cr-display text-[15px] font-medium text-cr-ink leading-tight">
                        {provider.name}
                      </h3>
                      <span className="rounded-full bg-cr-sand/65 px-2 py-0.5 text-[9px] font-medium text-cr-ink-secondary capitalize">
                        {provider.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-cr-ink-secondary">
                      <span className={cn("size-2 rounded-full", provider.isOpen ? "bg-cr-teal" : "bg-cr-ink-muted")} />
                      <span className="text-[11px]">{provider.isOpen ? "Open now" : "Closed"}</span>
                    </div>
                  </div>

                  <span className="font-cr-mono text-[11px] text-cr-ink-muted shrink-0 mt-0.5">
                    {distances[provider.id] !== undefined ? `${distances[provider.id].toFixed(1)} km` : "Distance unavailable"}
                  </span>
                </div>

                {/* Relevant matching service tags */}
                <div className="flex flex-wrap gap-1">
                  {provider.services.map((service) => (
                    <span
                      key={service}
                      className="rounded-full border border-cr-sand-deep/60 bg-cr-sand-light px-2 py-0.5 text-[9px] text-cr-ink-secondary font-medium"
                    >
                      {service.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>

                {/* Card Action Buttons (directions left · call/wa right) */}
                <div className="flex items-center justify-between border-t border-cr-sand-deep/40 pt-2.5">
                  {/* Directions — teal filled, low border-radius, far left */}
                  <button
                    type="button"
                    onClick={() => openDirections(provider.latitude, provider.longitude)}
                    className="inline-flex h-8 items-center justify-center rounded-[6px] bg-cr-teal px-3 text-white transition hover:opacity-90 active:scale-95"
                    aria-label="Get directions to provider"
                  >
                    <span className="text-[10px] font-medium leading-none">Get Direction</span>
                  </button>

                  {/* Call / WhatsApp — far right */}
                  <div className="flex items-center gap-1.5">
                    {provider.phone && (
                      <a
                        href={`tel:${provider.phone}`}
                        className="inline-flex size-8 items-center justify-center rounded-full border border-cr-sand-deep bg-white text-cr-teal hover:bg-cr-sand-light transition"
                        aria-label="Call provider phone link"
                      >
                        <Phone className="size-3.5" />
                      </a>
                    )}
                    {provider.whatsapp && (
                      <a
                        href={`https://wa.me/${provider.whatsapp.replace(/\+/g, "")}`}
                        className="inline-flex size-8 items-center justify-center rounded-full border border-cr-sand-deep bg-white text-cr-teal hover:bg-cr-sand-light transition"
                        aria-label="WhatsApp chat link"
                      >
                        <WhatsAppIcon className="size-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {directoryError && <p role="alert" className="rounded-xl bg-white p-4 text-sm">The CareRoute directory couldn’t load. Try again in a moment.</p>}
          {publicHospitals.length > 0 && (
            <section aria-label="Public hospital listings in Jos" className="space-y-2">
              <h2 className="px-1 text-sm font-semibold text-cr-ink">Public hospital listings in Jos</h2>
              <p className="px-1 text-xs text-cr-ink-secondary">From hospital websites. Not CareRoute partners; current availability is not confirmed.</p>
              {publicHospitals.map(hospital => (
                <article key={hospital.name} className="space-y-1 rounded-2xl border border-cr-sand-deep bg-white p-3">
                  <h3 className="font-cr-display text-base">{hospital.name}</h3>
                  <p className="text-sm text-cr-ink-secondary">{hospital.address}</p>
                  <a href={hospital.source} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center text-sm font-semibold text-cr-teal underline">Hospital website</a>
                </article>
              ))}
            </section>
          )}
          {!directoryError && filteredProviders.length === 0 && publicHospitals.length === 0 && (
            <div className="text-center py-12 px-4 rounded-[16px] bg-white border-[0.5px] border-[#E9DCC9]">
              <p className="text-sm font-medium text-cr-ink">{emergency ? "No emergency provider listed" : hospitalOnly ? "No matching hospitals in this directory" : "No matching providers found"}</p>
              {!emergency && <p className="mt-1 text-sm text-cr-ink-secondary">Try another name or area.</p>}
            </div>
          )}
          {hospitalOnly && !area && !showJosListings && !searchQuery.trim() && (
            <button type="button" className="min-h-10 rounded-xl bg-white px-3 text-sm underline" onClick={() => setShowJosListings(true)}>Browse public listings in Jos</button>
          )}
          {(hospitalOnly || emergency) && (
            <a href={mapsHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl bg-white px-3 text-sm font-semibold text-cr-teal underline">
              {emergency ? "Look up emergency departments on Maps" : "Search hospitals on Maps"}
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
