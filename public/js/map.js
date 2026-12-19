// Show page ka map — coordinates server ne pehle se geocode karke data-lat/data-lng me de diye hain.
// Browser se Nominatim ko har visit pe call nahi karte (unki usage policy ke against hai aur slow bhi).
(function () {
  "use strict";
  const el = document.getElementById("map");
  if (!el || typeof L === "undefined") return;
  const lat = parseFloat(el.dataset.lat);
  const lng = parseFloat(el.dataset.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return; // fallback message hi dikhega

  el.innerHTML = "";
  const map = L.map(el, { scrollWheelZoom: false }).setView([lat, lng], 12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  // Custom brand-colour pin (divIcon — Leaflet ki default marker images ki zaroorat nahi)
  const icon = L.divIcon({
    className: "",
    html: '<div class="map-pin"><i class="fa-solid fa-house"></i></div>',
    iconSize: [46, 46],
    iconAnchor: [23, 23],
  });
  // Popup me title textContent se — HTML injection nahi ho sakta
  const popup = document.createElement("div");
  const b = document.createElement("strong");
  b.textContent = el.dataset.title || "This stay";
  popup.appendChild(b);
  popup.appendChild(document.createElement("br"));
  popup.appendChild(document.createTextNode("Exact location provided after booking"));
  L.marker([lat, lng], { icon }).addTo(map).bindPopup(popup);
  // Approximate area dikhane ke liye halka circle
  L.circle([lat, lng], { radius: 800, color: "#e3434b", weight: 1, fillOpacity: 0.08 }).addTo(map);
})();
