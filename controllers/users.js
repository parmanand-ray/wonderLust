const User = require("../models/user.js");
const Listing = require("../models/listing.js");
const { safeBackUrl } = require("../utils/helpers.js");
const { createDemoUser } = require("../utils/demo.js");

module.exports.renderSignupForm = (req, res) => {
  if (req.user) return res.redirect("/listings");
  res.render("users/signup.ejs", { pageTitle: "Sign up", values: {} });
};

// POST /signup — naya user banao aur turant login kar do
module.exports.signup = async (req, res, next) => {
  const { username, email, password } = req.body;
  const renderError = (msg) =>
    res.status(400).render("users/signup.ejs", {
      pageTitle: "Sign up",
      formError: msg,
      values: { username, email },
    });
  try {
    // Ek email se ek hi account
    if (await User.exists({ email: email.toLowerCase() })) {
      return renderError("An account with this email already exists. Try logging in.");
    }
    const user = await User.register(new User({ username, email }), password);
    req.login(user, (err) => {
      if (err) return next(err);
      req.flash("success", `Welcome to WanderLust, ${user.username}!`);
      res.redirect("/listings");
    });
  } catch (err) {
    // passport-local-mongoose "UserExistsError" deta hai jab username le liya gaya ho
    if (err.name === "UserExistsError") return renderError("That username is taken. Please pick another.");
    next(err);
  }
};

module.exports.renderLoginForm = (req, res) => {
  if (req.user) return res.redirect("/listings");
  res.render("users/login.ejs", { pageTitle: "Log in" });
};

module.exports.login = (req, res) => {
  req.flash("success", `Welcome back, ${req.user.username}!`);
  res.redirect(res.locals.redirectUrl || "/listings");
};

// POST /demo — bina signup ke temporary account banao aur login kar do
module.exports.demoLogin = async (req, res, next) => {
  if (req.user) return res.redirect("/listings");
  const user = await createDemoUser();
  req.login(user, (err) => {
    if (err) return next(err);
    req.flash("success", "Welcome to the demo! Save stays, write reviews or list a space.");
    res.redirect(res.locals.redirectUrl || "/listings");
  });
};

// POST /logout (GET se logout hata diya — koi bhi site <img src="/logout"> se user ko logout kar sakti thi)
module.exports.logout = (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.flash("success", "You have been logged out. See you soon!");
    res.redirect("/listings");
  });
};

// ---------- Wishlist ----------

// GET /wishlist
module.exports.wishlist = async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: "wishlist",
    select: "title image images price city country location category",
  });
  // Delete ho chuki listings (null) filter kar do
  const listings = (user.wishlist || []).filter(Boolean);
  res.render("users/wishlist.ejs", { pageTitle: "Wishlist", listings });
};

// POST /wishlist/:id — add/remove toggle. fetch() se aaye to JSON, normal form se aaye to redirect.
module.exports.toggleWishlist = async (req, res) => {
  const { id } = req.params;
  const exists = await Listing.exists({ _id: id });
  const wantsJson = req.get("Accept") && req.get("Accept").includes("application/json");
  if (!exists) {
    if (wantsJson) return res.status(404).json({ ok: false, message: "Listing not found" });
    req.flash("error", "That listing doesn't exist anymore");
    return res.redirect("/listings");
  }
  const saved = (req.user.wishlist || []).some((w) => w.equals(id));
  // $addToSet / $pull atomic hain — double click se duplicate nahi banega
  await User.updateOne({ _id: req.user._id }, saved ? { $pull: { wishlist: id } } : { $addToSet: { wishlist: id } });
  if (wantsJson) return res.json({ ok: true, saved: !saved });
  req.flash("success", saved ? "Removed from your wishlist" : "Saved to your wishlist");
  res.redirect(safeBackUrl(req, `/listings/${id}`));
};
