const mongoose = require("mongoose");
const { Schema } = mongoose;
// passport-local-mongoose v9 plugin ko `default` me export karta hai (v8 me seedha function tha)
const passportLocalMongoose = require("passport-local-mongoose").default;

const userSchema = new Schema(
  {
    email: { type: String, required: true, trim: true, lowercase: true },
    // Wishlist — user ne jo listings ❤️ ki hain unki ids
    wishlist: [{ type: Schema.Types.ObjectId, ref: "Listing" }],
    // Forgot password: DB me sirf token ka sha256 hash rakhte hain (asli token sirf email me jaata hai)
    resetPasswordTokenHash: { type: String, index: true },
    resetPasswordExpires: Date,
    // Demo mode: sirf "Try demo" wale data me set hota hai — TTL index 24 ghante baad khud delete karta hai.
    // Default mat lagana, warna asli data bhi delete hone lagega.
    isDemo: Boolean,
    demoExpiresAt: Date,
  },
  { timestamps: true }
);

userSchema.index({ demoExpiresAt: 1 }, { expireAfterSeconds: 0 });

// username + hash/salt fields passport-local-mongoose khud add karta hai
userSchema.plugin(passportLocalMongoose);

module.exports = mongoose.model("User", userSchema);
