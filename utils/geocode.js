// Address -> lat/lng (OpenStreetMap Nominatim, free).
// Nominatim ki policy: max 1 request/second, proper User-Agent, aur results cache karna.
// Isliye: (1) memory cache, (2) result listing.geometry me DB me save, (3) requests ek queue me 1.1s gap se.

const cache = new Map(); // "address" -> {lat,lng} | null
let lastCall = 0;
let queue = Promise.resolve();

const USER_AGENT =
  process.env.GEOCODER_USER_AGENT || "WanderLust/1.0 (personal portfolio project)";
const DISABLED = process.env.GEOCODING_DISABLED === "true";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchNominatim(address) {
  const wait = Math.max(0, lastCall + 1100 - Date.now());
  if (wait) await sleep(wait);
  lastCall = Date.now();
  const url =
    "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" +
    encodeURIComponent(address);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000); // 5 sec se zyada wait nahi
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "en" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) return null;
    const lat = parseFloat(data[0].lat);
    const lng = parseFloat(data[0].lon);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  } finally {
    clearTimeout(timer);
  }
}

// Ek address ke liye coordinates — network fail ho to null (map ki jagah friendly message dikhega)
async function geocode(address) {
  if (DISABLED || !address) return null;
  const key = address.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const run = queue.then(() => fetchNominatim(address)).catch(() => null);
  queue = run.then(() => undefined);
  const result = await run;
  cache.set(key, result);
  return result;
}

// Listing ke fields se best address banao; pehle detailed, fail ho to sirf city/country try karo
async function geocodeListing(listing) {
  const parts = [listing.location, listing.city, listing.state, listing.country]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  const unique = [...new Set(parts.map((p) => p.toLowerCase()))];
  const full = unique.join(", ");
  let coords = await geocode(full);
  if (!coords && listing.country) {
    const fallback = [listing.city || listing.location, listing.country].filter(Boolean).join(", ");
    if (fallback.toLowerCase() !== full) coords = await geocode(fallback);
  }
  return coords;
}

// Listing ka geometry background me update karo aur DB me save — request ko block nahi karta
async function refreshListingGeometry(listing) {
  try {
    const coords = await geocodeListing(listing);
    // updateOne — poora document save nahi karte, taaki beech me hua koi edit overwrite na ho
    const Listing = listing.constructor;
    if (coords) {
      await Listing.updateOne({ _id: listing._id }, { $set: { geometry: coords }, $unset: { geocodeFailedAt: 1 } });
    } else {
      await Listing.updateOne({ _id: listing._id }, { $set: { geocodeFailedAt: new Date() } });
    }
    return coords;
  } catch (e) {
    console.warn("[geocode] failed:", e.message);
    return null;
  }
}

module.exports = { geocode, geocodeListing, refreshListingGeometry };
