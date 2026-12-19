// Saari categories ek hi jagah — model enum, Joi validation aur UI chips sab yahin se padhte hain
// (pehle har file me alag list thi, isliye "Farms" ka value galti se "fa-bed" ho gaya tha)
const CATEGORIES = [
  { value: "trending", label: "Trending", icon: "fa-fire" },
  { value: "rooms", label: "Rooms", icon: "fa-bed" },
  { value: "beachfront", label: "Beachfront", icon: "fa-umbrella-beach" },
  { value: "amazing-views", label: "Amazing Views", icon: "fa-mountain" },
  { value: "amazing-pools", label: "Amazing Pools", icon: "fa-person-swimming" },
  { value: "cabins", label: "Cabins", icon: "fa-house-chimney" },
  { value: "castles", label: "Castles", icon: "fa-chess-rook" },
  { value: "lakefront", label: "Lakefront", icon: "fa-water" },
  { value: "treehouse", label: "Treehouse", icon: "fa-tree" },
  { value: "tiny-homes", label: "Tiny Homes", icon: "fa-house" },
  { value: "top-of-the-world", label: "Top of the World", icon: "fa-flag" },
  { value: "tropical", label: "Tropical", icon: "fa-sun" },
  { value: "islands", label: "Islands", icon: "fa-mountain-sun" },
  { value: "farms", label: "Farms", icon: "fa-tractor" },
  { value: "icons", label: "Icons", icon: "fa-ticket" },
  { value: "towers", label: "Towers", icon: "fa-tower-observation" },
];

const CATEGORY_VALUES = CATEGORIES.map((c) => c.value);

// Value se label nikalne ke liye chhota helper (purane DB documents me unknown value ho to wahi dikha do)
function categoryLabel(value) {
  const found = CATEGORIES.find((c) => c.value === value);
  return found ? found.label : value || "Stay";
}

module.exports = { CATEGORIES, CATEGORY_VALUES, categoryLabel };
