import { api } from "./client.js";

/** Browser GPS fix, or { error } when the user denies / it is unavailable. */
export const getPosition = () => new Promise((resolve) => {
  if (!navigator.geolocation) return resolve({ error: "unavailable" });
  navigator.geolocation.getCurrentPosition(
    (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy, timestamp: p.timestamp, capturedAt: new Date(p.timestamp).toISOString() }),
    (e) => resolve({ error: e.code === 1 ? "denied" : "unavailable" }),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
});

/**
 * Check in / out. When the workspace enforces a geofence the backend first answers
 * LOCATION_PERMISSION_REQUIRED with a challenge; we then send the GPS fix with it.
 */
export async function punch(kind) {
  try {
    return await api.patch(`/api/attendance/${kind}`, {});
  } catch (e) {
    if (e.data?.code !== "LOCATION_PERMISSION_REQUIRED" || !e.data.challenge) throw e;
    const pos = await getPosition();
    return api.patch(`/api/attendance/${kind}`, pos.error
      ? { challenge: e.data.challenge, locationError: pos.error === "denied" ? "denied" : "unavailable" }
      : { challenge: e.data.challenge, location: { ...pos, sentAt: new Date().toISOString() } });
  }
}
