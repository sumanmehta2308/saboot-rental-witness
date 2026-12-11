export function useGeolocation() {
  const getCoordinates = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        () => resolve(null), 
        { enableHighAccuracy: true, timeout: 4000, maximumAge: 60000 }
      );
    });

  return { getCoordinates };
}
