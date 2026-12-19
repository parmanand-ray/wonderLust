const mongoose = require("mongoose");
const { Schema } = mongoose;
const passportLocalMongoose = require("passport-local-mongoose");

const userSchema = new Schema(
  {
    email: { type: String, required: true, trim: true, lowercase: true },
    // Wishlist — user ne jo listings ❤️ ki hain unki ids
    wishlist: [{ type: Schema.Types.ObjectId, ref: "Listing" }],
    // Forgot password: DB me sirf token ka sha256 hash rakhte hain (asli token sirf email me jaata hai)
    resetPasswordTokenHash: { type: String, index: true },
    resetPasswordExpires: Date,
  },
  { timestamps: true }
);

// username + hash/salt fields passport-local-mongoose khud add karta hai
userSchema.plugin(passportLocalMongoose);

module.exports = mongoose.model("User", userSchema);
