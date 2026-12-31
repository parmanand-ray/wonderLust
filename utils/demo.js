// Demo mode — "Try demo" har visitor ko apna alag temporary account deta hai (24 ghante).
// Demo user ki listings aur reviews sirf usi ko dikhte hain, public site pe nahi.
const crypto = require("crypto");
const User = require("../models/user.js");
const Listing = require("../models/listing.js");

const DEMO_TTL_MS = 24 * 60 * 60 * 1000;
const demoExpiry = () => new Date(Date.now() + DEMO_TTL_MS);

// Naye document me jodne wale fields (asli user ke liye khali)
const demoFields = (user) => (user && user.isDemo ? { demoExpiresAt: demoExpiry() } : {});

// Mongo filter: asli data + (demo user ho to) sirf uska apna demo data. field = "owner" ya "author"
const visibleTo = (user, field) => ({
  $or: [{ demoExpiresAt: null }, ...(user && user.isDemo ? [{ [field]: user._id }] : [])],
});

async function createDemoUser() {
  // Wishlist khali na lage, isliye 3 stays pehle se save
  const saved = await Listing.find({ demoExpiresAt: null }).select("_id").sort({ _id: 1 }).limit(3).lean();
  const tag = crypto.randomBytes(6).toString("hex");
  // Password set hi nahi hota, isliye is account me login form se koi nahi ghus sakta
  return User.create({
    username: `guest-${tag}`,
    email: `guest-${tag}@demo.invalid`,
    wishlist: saved.map((l) => l._id),
    isDemo: true,
    demoExpiresAt: demoExpiry(),
  });
}

module.exports = { demoFields, visibleTo, createDemoUser };
