const mongoose = require("mongoose");
const Schema = mongoose.Schema;
const Review = require("./review.js");
const { CATEGORY_VALUES } = require("../utils/categories.js");

// Ek image ka shape — Cloudinary se aaye to filename = public_id, URL wali image me filename = "url"
const imageSchema = new Schema(
  {
    url: String,
    filename: String,
  },
  { _id: false }
);

const listingSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: String,
    // `image` = cover photo (purane documents isi field me hain, isliye shape same rakha hai)
    image: imageSchema,
    // `images` = baaki gallery photos (naya feature — purane docs me khali array rahega)
    images: { type: [imageSchema], default: [] },
    price: { type: Number, min: 0 },
    location: String,
    city: String,
    state: String,
    country: String,
    // Map ke liye coordinates — geocoding ek baar karke yahin cache kar lete hain
    geometry: {
      lat: Number,
      lng: Number,
    },
    // Geocoding fail hua to baar-baar Nominatim ko hit na karein, isliye time note kar lete hain
    geocodeFailedAt: Date,
    reviews: [{ type: Schema.Types.ObjectId, ref: "Review" }],
    owner: { type: Schema.Types.ObjectId, ref: "User" },
    category: {
      type: String,
      enum: CATEGORY_VALUES,
      required: true,
    },
    // Demo mode: sirf "Try demo" wale data me set hota hai — TTL index 24 ghante baad khud delete karta hai.
    // Default mat lagana, warna asli data bhi delete hone lagega.
    demoExpiresAt: Date,
  },
  { timestamps: true }
);

// Search/filter fast chale isliye kuch indexes
listingSchema.index({ category: 1 });
listingSchema.index({ price: 1 });
listingSchema.index({ owner: 1 });
listingSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

// Listing delete hote hi uske saare reviews bhi delete ho jaayein
listingSchema.post("findOneAndDelete", async (listing) => {
  if (listing && listing.reviews && listing.reviews.length) {
    await Review.deleteMany({ _id: { $in: listing.reviews } });
  }
});

const Listing = mongoose.model("Listing", listingSchema);
module.exports = Listing;
