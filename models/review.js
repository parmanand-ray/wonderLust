const mongoose = require("mongoose");
const { Schema } = mongoose;

const reviewSchema = new Schema({
  comment: { type: String, trim: true, maxlength: 1000 },
  rating: { type: Number, min: 1, max: 5, required: true },
  // Pehle `Date.now()` tha — woh server start hote waqt ek hi baar chalta tha, isliye sab reviews ki date same aati thi.
  // Ab function pass kiya hai, to har review ki apni date banegi.
  date: { type: Date, default: Date.now },
  author: { type: Schema.Types.ObjectId, ref: "User" },
  // Sirf demo reviews me set hota hai — TTL index khud delete karta hai
  demoExpiresAt: Date,
});
reviewSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Review", reviewSchema);
