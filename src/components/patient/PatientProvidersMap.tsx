"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import L from "leaflet";

interface MapProviderItem {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  services: string[];
}

interface ProvidersMapProps {
  providers: MapProviderItem[];
  patientCoords: { lat: number; lng: number } | null;
  fallbackCenter: { lat: number; lng: number };
  emergency: boolean;
  onSelectProvider: (id: string) => void;
  selectedProviderId: string | null;
}

// Map center controller hook
function ChangeMapCenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], 13);
  }, [center, map]);
  return null;
}

// Custom markers using L.divIcon
const getTealIcon = (name: string, isSelected: boolean) => {
  return L.divIcon({
    className: "custom-leaflet-teal-marker",
    html: `
      <div class="flex flex-col items-center">
        <div class="flex size-9 items-center justify-center rounded-full border-[2.5px] border-white text-white font-semibold shadow-md transition-all ${
          isSelected ? "bg-cr-ink scale-110 ring-4 ring-cr-teal/30" : "bg-cr-teal hover:scale-105"
        }">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-cross"><path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h5v5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2h-2z"/></svg>
        </div>
        <div class="h-2 w-2 -translate-y-[3px] rotate-45 border-r border-b border-white ${
          isSelected ? "bg-cr-ink" : "bg-cr-teal"
        }"></div>
      </div>
    `,
    iconSize: [36, 40],
    iconAnchor: [18, 40],
  });
};

const getCoralIcon = (name: string, isSelected: boolean) => {
  return L.divIcon({
    className: "custom-leaflet-coral-marker",
    html: `
      <div class="flex flex-col items-center">
        <div class="flex size-9 items-center justify-center rounded-full border-[2.5px] border-white text-white font-semibold shadow-md transition-all ${
          isSelected ? "bg-cr-ink scale-110 ring-4 ring-cr-coral/30" : "bg-cr-coral hover:scale-105"
        }">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-shield-alert"><path d="M20 13c0 5-3.5 7.5-7.66 9.7a1 1 0 0 1-.68 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 .76-.97l8-2a1 1 0 0 1 .48 0l8 2A1 1 0 0 1 20 6v7z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
        </div>
        <div class="h-2 w-2 -translate-y-[3px] rotate-45 border-r border-b border-white ${
          isSelected ? "bg-cr-ink" : "bg-cr-coral"
        }"></div>
      </div>
    `,
    iconSize: [36, 40],
    iconAnchor: [18, 40],
  });
};

const getPatientIcon = () => {
  return L.divIcon({
    className: "custom-leaflet-patient-marker",
    html: `
      <div class="relative flex size-7 items-center justify-center">
        <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-60"></span>
        <span class="relative size-4 rounded-full border-[2px] border-white bg-blue-500 shadow-md"></span>
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
};

export default function PatientProvidersMap({
  providers,
  patientCoords, fallbackCenter,
  onSelectProvider,
  selectedProviderId,
}: ProvidersMapProps) {
  const center = patientCoords ?? fallbackCenter;
  return (
    <div className="h-full w-full relative z-0">
      <MapContainer
        key="providers-map"
        center={[center.lat, center.lng]}
        zoom={13}
        className="h-full w-full"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          maxZoom={20}
        />

        {/* Patient Location Marker */}
        {patientCoords && <Marker position={[patientCoords.lat, patientCoords.lng]} icon={getPatientIcon()} />}

        {/* Provider Markers */}
        {providers.map((provider) => {
          const isEmergency = provider.services.includes("emergency_care");
          const isSelected = selectedProviderId === provider.id;
          const markerIcon = isEmergency ? getCoralIcon(provider.name, isSelected) : getTealIcon(provider.name, isSelected);

          return (
            <Marker
              key={provider.id}
              position={[provider.latitude, provider.longitude]}
              icon={markerIcon}
              eventHandlers={{
                click: () => {
                  onSelectProvider(provider.id);
                },
              }}
            />
          );
        })}

        <ChangeMapCenter center={center} />
      </MapContainer>
    </div>
  );
}
