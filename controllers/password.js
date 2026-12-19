// Forgot / reset password flow
const crypto = require("crypto");
const User = require("../models/user.js");
const { forgotSchema, resetSchema } = require("../schema.js");
const { joiMessage } = require("../middleware.js");
const { sendResetEmail } = require("../utils/mailer.js");

const TOKEN_TTL_MS = 30 * 60 * 1000; // link 30 minute tak valid
// Email enumeration se bachne ke liye har case me yahi ek message
const GENERIC_MSG = "If an account with that email exists, a reset link has been sent.";

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

// Reset link ka base URL — APP_URL env se, warna current request ka host
function appUrl(req) {
  return (process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
}

// Token valid hai (hash match + expiry baaki) to user do, warna null
async function findUserByToken(token) {
  if (!/^[a-f0-9]{64}$/.test(token || "")) return null; // format hi galat hai to DB query bhi mat karo
  return User.findOne({
    resetPasswordTokenHash: hashToken(token),
    resetPasswordExpires: { $gt: new Date() },
  });
}

module.exports.renderForgot = (req, res) => {
  res.render("users/forgot.ejs", { pageTitle: "Forgot password" });
};

// POST /forgot — hamesha same generic message (chahe email mile ya na mile)
module.exports.forgot = async (req, res) => {
  const { error, value } = forgotSchema.validate(req.body, { stripUnknown: true });
  if (error) {
    return res.status(400).render("users/forgot.ejs", {
      pageTitle: "Forgot password",
      formError: "Please enter a valid email address.",
      email: typeof req.body.email === "string" ? req.body.email : "",
    });
  }
  // Ek email pe purane accounts duplicate ho sakte hain (pehle unique check nahi tha) — sabko link bhejo
  const users = await User.find({ email: value.email.toLowerCase() });
  for (const user of users) {
    const token = crypto.randomBytes(32).toString("hex");
    // Naya request purane token ko replace kar deta hai
    user.resetPasswordTokenHash = hashToken(token);
    user.resetPasswordExpires = new Date(Date.now() + TOKEN_TTL_MS);
    await user.save();
    await sendResetEmail({
      to: user.email,
      username: user.username,
      resetUrl: `${appUrl(req)}/reset-password/${token}`,
    });
  }
  req.flash("success", GENERIC_MSG);
  res.redirect("/login");
};

// GET /reset-password/:token
module.exports.renderReset = async (req, res) => {
  const user = await findUserByToken(req.params.token);
  if (!user) {
    return res.status(400).render("users/reset.ejs", { pageTitle: "Reset password", invalid: true });
  }
  res.render("users/reset.ejs", { pageTitle: "Reset password", token: req.params.token });
};

// POST /reset-password/:token — naya password set karo, token clear (single use)
module.exports.reset = async (req, res, next) => {
  const { token } = req.params;
  const user = await findUserByToken(token);
  if (!user) {
    return res.status(400).render("users/reset.ejs", { pageTitle: "Reset password", invalid: true });
  }
  const { error, value } = resetSchema.validate(req.body, { stripUnknown: true });
  if (error) {
    return res.status(400).render("users/reset.ejs", {
      pageTitle: "Reset password",
      token,
      formError: joiMessage(error),
    });
  }
  await user.setPassword(value.password); // passport-local-mongoose naya salt + hash banata hai
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  // Seedha login kar do — achha UX
  req.login(user, (err) => {
    if (err) return next(err);
    req.flash("success", "Your password has been updated. You're now logged in.");
    res.redirect("/listings");
  });
};
