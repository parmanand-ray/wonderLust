const mongoose = require("mongoose");
const Listing = require("./models/listing.js");
const Review = require("./models/review.js");
const ExpressError = require("./utils/ExpressError.js");
const { listingSchema, reviewSchema, signupSchema } = require("./schema.js");

// Joi error ko readable message me badlo ("listing.title" ki jagah "Title")
function joiMessage(error) {
  return error.details
    .map((d) => d.message.replace(/"listing\.|"review\.|"/g, "").replace(/^\w/, (c) => c.toUpperCase()))
    .join(". ");
}
module.exports.joiMessage = joiMessage;

// Login zaroori hai — nahi hai to login page pe bhejo aur baad me wapas yahin laao
module.exports.isLoggedIn = (req, res, next) => {
  if (!req.isAuthenticated()) {
    // Sirf GET pages yaad rakho; POST/DELETE URL pe baad me GET redirect karne se 404 aata tha
    if (req.method === "GET") req.session.redirectUrl = req.originalUrl;
    req.flash("error", "Please log in to continue");
    return res.redirect("/login");
  }
  next();
};

// Login ke baad session regenerate hota hai, isliye redirect URL pehle hi res.locals me copy kar lo
module.exports.redirectUrl = (req, res, next) => {
  if (req.session.redirectUrl) {
    res.locals.redirectUrl = req.session.redirectUrl;
  }
  next();
};

// Galat/invalid Mongo id (jaise /listings/abc) pe 500 crash ki jagah seedha 404
module.exports.validateId = (...names) => (req, res, next) => {
  for (const name of names) {
    if (req.params[name] && !mongoose.isValidObjectId(req.params[name])) {
      return next(new ExpressError(404, "We couldn't find that page"));
    }
  }
  next();
};

// Sirf listing ka owner hi edit/delete kar sakta hai (UI me button chhupana kaafi nahi, server pe check zaroori)
module.exports.isOwner = async (req, res, next) => {
  const { id } = req.params;
  const listing = await Listing.findById(id);
  if (!listing) {
    req.flash("error", "That listing doesn't exist anymore");
    return res.redirect("/listings");
  }
  if (!listing.owner || !listing.owner.equals(req.user._id)) {
    req.flash("error", "Only the host of this listing can make changes");
    return res.redirect(`/listings/${id}`);
  }
  res.locals.listingDoc = listing; // controller dobara DB query na kare
  next();
};

// Review sirf uska author hi delete kar sakta hai — aur review isi listing ka hona chahiye
module.exports.isReviewAuthor = async (req, res, next) => {
  const { id, reviewId } = req.params;
  const review = await Review.findById(reviewId);
  if (!review) {
    req.flash("error", "That review doesn't exist anymore");
    return res.redirect(`/listings/${id}`);
  }
  if (!review.author || !review.author.equals(req.user._id)) {
    req.flash("error", "You can only delete your own reviews");
    return res.redirect(`/listings/${id}`);
  }
  next();
};

// Listing form validation — fail ho to error page ki jagah form dobara dikhao (bhara hua data ke saath)
module.exports.validateListing = (req, res, next) => {
  const { error, value } = listingSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    res.locals.validationError = joiMessage(error);
    res.locals.formValues = (req.body && req.body.listing) || {};
    return next(); // controller decide karega ki kaunsa form re-render karna hai
  }
  req.body = value; // trimmed + converted values aage jaayengi
  next();
};

module.exports.validateReview = (req, res, next) => {
  const { error, value } = reviewSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
  if (error) {
    req.flash("error", joiMessage(error));
    return res.redirect(`/listings/${req.params.id}#reviews`);
  }
  req.body = value;
  next();
};

module.exports.validateSignup = (req, res, next) => {
  const { error, value } = signupSchema.validate(req.body, { abortEarly: true, stripUnknown: true });
  if (error) {
    return res.status(400).render("users/signup.ejs", {
      pageTitle: "Sign up",
      formError: joiMessage(error),
      values: { username: req.body.username, email: req.body.email },
    });
  }
  req.body = value;
  next();
};

// NoSQL injection se bachao: body/query me "$" ya "." se shuru hone wali keys hata do
// (jaise username[$ne]=x bhej ke query todne ki koshish)
function stripDangerousKeys(obj) {
  if (!obj || typeof obj !== "object") return;
  for (const key of Object.keys(obj)) {
    if (key.startsWith("$") || key.includes(".")) {
      delete obj[key];
    } else {
      stripDangerousKeys(obj[key]);
    }
  }
}
module.exports.sanitize = (req, res, next) => {
  stripDangerousKeys(req.body);
  stripDangerousKeys(req.query);
  stripDangerousKeys(req.params);
  next();
};

// Login/signup form pe plain strings hi aane chahiye (object bhej ke passport ko confuse na kare)
module.exports.requireStringCreds = (req, res, next) => {
  if (typeof req.body.username !== "string" || typeof req.body.password !== "string") {
    req.flash("error", "Please enter your username and password");
    return res.redirect(req.path);
  }
  next();
};
