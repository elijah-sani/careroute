export function createGoogleMapsDirectionsUrl(
  latitude: number,
  longitude: number,
) {
  const destination = `${latitude},${longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}
