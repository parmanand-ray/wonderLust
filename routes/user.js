const express = require("express");
const router = express.Router();
const passport = require("passport");
const rateLimit = require("express-rate-limit");
const wrapAsync = require("../utils/wrapAsync.js");
const { redirectUrl, isLoggedIn, validateSignup, validateId, requireStringCreds } = require("../middleware.js");
const userController = require("../controllers/users.js");
const listingController = require("../controllers/listings.js");
const passwordController = require("../controllers/password.js");

// Brute-force se bachao: ek IP se 15 minute me max 20 login/signup attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash("error", "Too many attempts. Please wait a few minutes and try again.");
    res.status(429).redirect(req.path);
  },
});

// Demo account banana: ek IP se 15 minute me max 10
const demoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.DEMO_RATE_LIMIT) || 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash("error", "Too many demo sessions. Please wait a few minutes and try again.");
    res.status(429).redirect("/login");
  },
});
router.post("/demo", demoLimiter, redirectUrl, wrapAsync(userController.demoLogin));

router
  .route("/signup")
  .get(userController.renderSignupForm)
  .post(authLimiter, validateSignup, wrapAsync(userController.signup));

router
  .route("/login")
  .get(userController.renderLoginForm)
  .post(
    authLimiter,
    requireStringCreds,
    redirectUrl,
    passport.authenticate("local", {
      failureRedirect: "/login",
      failureFlash: "Invalid username or password",
    }),
    userController.login
  );

router.post("/logout", userController.logout);

// Forgot / reset password — inpe bhi rate limit (email spam aur token guessing se bachav)
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RESET_RATE_LIMIT) || 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash("error", "Too many requests. Please wait a few minutes and try again.");
    res.status(429).redirect("/forgot");
  },
});
router.route("/forgot").get(passwordController.renderForgot).post(resetLimiter, wrapAsync(passwordController.forgot));
router
  .route("/reset-password/:token")
  .get(resetLimiter, wrapAsync(passwordController.renderReset))
  .post(resetLimiter, wrapAsync(passwordController.reset));

// fetch() wale wishlist button ke liye: login nahi hai to JSON 401 (HTML redirect nahi)
const loggedInOrJson = (req, res, next) => {
  if (!req.isAuthenticated() && (req.get("Accept") || "").includes("application/json")) {
    return res.status(401).json({ ok: false, login: "/login" });
  }
  isLoggedIn(req, res, next);
};

router.get("/wishlist", isLoggedIn, wrapAsync(userController.wishlist));
router.post("/wishlist/:id", validateId("id"), loggedInOrJson, wrapAsync(userController.toggleWishlist));
router.get("/my-listings", isLoggedIn, wrapAsync(listingController.myListings));

module.exports = router;
