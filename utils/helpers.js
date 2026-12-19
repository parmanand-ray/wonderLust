// Views aur controllers dono me use hone wale chhote helpers

// Jab listing ki koi image hi na ho to yeh placeholder dikhate hain (crash nahi hoga)
const PLACEHOLDER_IMAGE =
  "https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=1200&q=60";

const TAX_RATE = 0.18; // 18% GST — "total after taxes" toggle isi se calculate hota hai

// Purane documents me sirf `image` hota tha, naye me `image` + `images[]` — dono ko ek list me jod do
function listingImages(listing) {
  const all = [];
  if (listing && listing.image && listing.image.url) all.push(listing.image);
  if (listing && Array.isArray(listing.images)) {
    for (const img of listing.images) if (img && img.url) all.push(img);
  }
  return all.length ? all : [{ url: PLACEHOLDER_IMAGE, filename: "placeholder" }];
}

function coverImage(listing) {
  return listingImages(listing)[0].url;
}

// Price ko Indian format me dikhana (price missing ho to crash na ho)
function formatPrice(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "—";
  return Math.round(num).toLocaleString("en-IN");
}

// User input ko regex me daalne se pehle escape karo (warna ".*" jaisa input poori DB scan karwa dega)
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Average rating + har star ka count (show page ke breakdown ke liye)
function ratingSummary(reviews) {
  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let total = 0;
  let count = 0;
  for (const r of reviews || []) {
    const rating = Number(r && r.rating);
    if (rating >= 1 && rating <= 5) {
      breakdown[Math.round(rating)] += 1;
      total += rating;
      count += 1;
    }
  }
  return { avg: count ? total / count : 0, count, breakdown };
}

// Sirf apne hi site ke andar redirect allow karo (open-redirect se bachne ke liye)
function safeBackUrl(req, fallback) {
  const ref = req.get("Referrer") || req.get("Referer");
  if (!ref) return fallback;
  try {
    const url = new URL(ref);
    if (url.host !== req.get("host")) return fallback;
    return url.pathname + url.search;
  } catch (e) {
    return fallback;
  }
}

module.exports = {
  PLACEHOLDER_IMAGE,
  TAX_RATE,
  listingImages,
  coverImage,
  formatPrice,
  escapeRegex,
  ratingSummary,
  safeBackUrl,
};
