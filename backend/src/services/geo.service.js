const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export function evaluatePhotoLocation({
  buildingLocation,
  photoLocation,
  thresholdMeters = 200,
}) {
  const hasBuildingGps =
    typeof buildingLocation?.lat === 'number' && typeof buildingLocation?.lng === 'number';
  const hasPhotoGps =
    typeof photoLocation?.lat === 'number' && typeof photoLocation?.lng === 'number';

  if (!hasPhotoGps || !hasBuildingGps) {
    return {
      distanceMeters: null,
      locationMismatchFlag: false,
      gpsUnavailableFlag: !hasPhotoGps,
    };
  }

  const distanceMeters = calculateDistanceMeters(
    buildingLocation.lat,
    buildingLocation.lng,
    photoLocation.lat,
    photoLocation.lng
  );

  return {
    distanceMeters,
    locationMismatchFlag: distanceMeters > thresholdMeters,
    gpsUnavailableFlag: false,
  };
}
