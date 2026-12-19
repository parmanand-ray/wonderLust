// Seed script — demo users, 29 listings (category + city + map coordinates ke saath) aur kuch reviews daalta hai.
// Chalane ka tareeka:  npm run seed
// Production/remote DB pe galti se data delete na ho, isliye local ke alawa "--yes" flag zaroori hai.
if (process.env.NODE_ENV !== "production") require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");
const initData = require("./data.js");
const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const User = require("../models/user.js");

// Har sample listing ke liye extra info (same order me jaisa data.js me hai)
// [category, city, state, lat, lng]
const EXTRAS = [
  ["beachfront", "Malibu", "California", 34.0259, -118.7798],
  ["rooms", "New York City", "New York", 40.7128, -74.006],
  ["cabins", "Aspen", "Colorado", 39.1911, -106.8175],
  ["amazing-views", "Florence", "Tuscany", 43.7696, 11.2558],
  ["treehouse", "Portland", "Oregon", 45.5152, -122.6784],
  ["beachfront", "Cancun", "Quintana Roo", 21.1619, -86.8515],
  ["lakefront", "South Lake Tahoe", "California", 38.9399, -119.9772],
  ["towers", "Los Angeles", "California", 34.0522, -118.2437],
  ["top-of-the-world", "Verbier", "Valais", 46.0961, 7.2286],
  ["trending", "Serengeti", "Mara", -2.3333, 34.8333],
  ["icons", "Amsterdam", "North Holland", 52.3676, 4.9041],
  ["islands", "Nadi", "Western Division", -17.7765, 177.4356],
  ["tiny-homes", "Cotswolds", "England", 51.833, -1.8433],
  ["rooms", "Boston", "Massachusetts", 42.3601, -71.0589],
  ["tropical", "Ubud", "Bali", -8.5069, 115.2625],
  ["amazing-views", "Banff", "Alberta", 51.1784, -115.5708],
  ["amazing-pools", "Miami", "Florida", 25.7617, -80.1918],
  ["amazing-pools", "Phuket", "Phuket", 7.8804, 98.3923],
  ["castles", "Inverness", "Scotland", 57.4778, -4.2247],
  ["towers", "Dubai", "Dubai", 25.2048, 55.2708],
  ["cabins", "Bozeman", "Montana", 45.677, -111.0429],
  ["beachfront", "Mykonos", "South Aegean", 37.4467, 25.3289],
  ["treehouse", "Monteverde", "Puntarenas", 10.3, -84.8167],
  ["farms", "Charleston", "South Carolina", 32.7765, -79.9311],
  ["trending", "Tokyo", "Tokyo", 35.6762, 139.6503],
  ["lakefront", "Lake Winnipesaukee", "New Hampshire", 43.6, -71.35],
  ["islands", "Malé", "Kaafu Atoll", 4.1755, 73.5093],
  ["top-of-the-world", "Aspen", "Colorado", 39.1911, -106.8175],
  ["tropical", "Tamarindo", "Guanacaste", 10.2993, -85.8371],
];

const COMMENTS = [
  "Absolutely loved our stay — spotless, cosy and the host was super helpful.",
  "Great location and beautiful views. Would definitely come back!",
  "Nice place overall, check-in was smooth. Wi-Fi could be faster.",
  "Exactly like the photos. Perfect for a weekend getaway.",
  "Decent stay, a bit noisy at night but good value for money.",
];

// Asli kaam — tests bhi isi function ko call kar sakte hain
async function seedDatabase() {
  await Promise.all([Listing.deleteMany({}), Review.deleteMany({})]);
  await User.deleteMany({ username: { $in: ["demo", "traveller"] } });

  const demoPassword = process.env.SEED_USER_PASSWORD || "demo12345";
  const host = await User.register(new User({ username: "demo", email: "demo@wanderlust.dev" }), demoPassword);
  const guest = await User.register(
    new User({ username: "traveller", email: "traveller@wanderlust.dev" }),
    demoPassword
  );

  const allUrls = initData.data.map((d) => d.image.url);
  const docs = initData.data.map((obj, i) => {
    const [category, city, state, lat, lng] = EXTRAS[i] || ["rooms", obj.location, "", null, null];
    return {
      ...obj,
      category,
      city,
      state,
      geometry: lat !== null ? { lat, lng } : undefined,
      // Gallery demo ke liye 2 extra photos
      images: [allUrls[(i + 7) % allUrls.length], allUrls[(i + 13) % allUrls.length]].map((url) => ({
        url,
        filename: "listingimage",
      })),
      owner: host._id,
    };
  });
  const listings = await Listing.insertMany(docs);

  // Har doosri listing pe 1-2 demo reviews, taaki ratings aur breakdown dikhe
  for (let i = 0; i < listings.length; i += 2) {
    const review = await Review.create({
      rating: [5, 4, 5, 3, 4][i % 5],
      comment: COMMENTS[i % COMMENTS.length],
      author: guest._id,
    });
    listings[i].reviews.push(review._id);
    await listings[i].save();
  }
  return { listings: listings.length, users: ["demo", "traveller"] };
}

module.exports = { seedDatabase };

// Direct `node init/index.js` chalaya ho tabhi neeche wala code chale
if (require.main === module) {
  const url = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/wanderlust";
  const isLocal = /127\.0\.0\.1|localhost/.test(url);
  if (!isLocal && !process.argv.includes("--yes")) {
    console.error("Refusing to wipe a non-local database. Re-run with:  npm run seed -- --yes");
    process.exit(1);
  }
  mongoose
    .connect(url)
    .then(seedDatabase)
    .then((r) => console.log(`Seeded ${r.listings} listings. Demo logins: ${r.users.join(", ")}`))
    .catch((err) => {
      console.error("Seeding failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
