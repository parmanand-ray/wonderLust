// Server-side validation (Joi) — browser validation bypass ho jaaye tab bhi galat data DB me na jaaye
const Joi = require("joi");
const { CATEGORY_VALUES } = require("./utils/categories.js");

// Har text field trim + max length, taaki koi 10MB ka title na bhej de
const text = (max) => Joi.string().trim().max(max);

module.exports.listingSchema = Joi.object({
  listing: Joi.object({
    title: text(100).min(3).required(),
    description: text(2000).min(10).required(),
    price: Joi.number().min(0).max(10000000).required(),
    location: text(120).required(),
    city: text(80).allow("").default(""),
    state: text(80).allow("").default(""),
    country: text(80).required(),
    category: Joi.string().valid(...CATEGORY_VALUES).required().messages({
      "any.only": "Please choose a valid category",
    }),
    // Cloudinary na ho to image URLs (ek line me ek) bhi de sakte hain
    imageUrls: Joi.string().allow("").max(3000).default(""),
  }).required(),
  // Edit form me jo images hatani hain unke URLs
  deleteImages: Joi.alternatives()
    .try(Joi.array().items(Joi.string().max(1000)).max(20), Joi.string().max(1000))
    .optional(),
});

module.exports.reviewSchema = Joi.object({
  review: Joi.object({
    rating: Joi.number().integer().min(1).max(5).required().messages({
      "any.required": "Please select a star rating",
      "number.min": "Please select a star rating",
    }),
    comment: text(1000).min(3).required(),
  }).required(),
});

module.exports.signupSchema = Joi.object({
  username: Joi.string()
    .trim()
    .min(3)
    .max(30)
    .pattern(/^[a-zA-Z0-9_.-]+$/)
    .required()
    .messages({
      "string.pattern.base": "Username can only contain letters, numbers, dot, dash and underscore",
    }),
  email: Joi.string().trim().email().max(120).required(),
  password: Joi.string().min(8).max(128).required().messages({
    "string.min": "Password must be at least 8 characters",
  }),
});

// Index page ke query params — galat value aaye to default use hoga, error nahi
module.exports.listingQuerySchema = Joi.object({
  q: Joi.string().trim().max(80).allow(""),
  category: Joi.string().valid(...CATEGORY_VALUES).allow(""),
  // purana URL format (?filter=farms / ?city=goa) bhi chalta rahe
  filter: Joi.string().valid(...CATEGORY_VALUES).allow(""),
  city: Joi.string().trim().max(80).allow(""),
  minPrice: Joi.number().min(0).allow(""),
  maxPrice: Joi.number().min(0).allow(""),
  sort: Joi.string().valid("recommended", "newest", "price-asc", "price-desc", "rating").allow(""),
  page: Joi.number().integer().min(1).max(1000).allow(""),
});

// Forgot password form — sirf email
module.exports.forgotSchema = Joi.object({
  email: Joi.string().trim().email().max(120).required(),
});

// Naya password + confirm — dono same hone chahiye
module.exports.resetSchema = Joi.object({
  password: Joi.string().min(8).max(128).required().messages({
    "string.min": "Password must be at least 8 characters",
  }),
  confirm: Joi.string().valid(Joi.ref("password")).required().messages({
    "any.only": "Passwords don't match",
  }),
});
