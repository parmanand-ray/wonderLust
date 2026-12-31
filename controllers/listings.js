const mongoose = require("mongoose");
const Listing = require("../models/listing.js");
const User = require("../models/user.js");
const { listingQuerySchema } = require("../schema.js");
const { CATEGORIES } = require("../utils/categories.js");
const { escapeRegex, listingImages, ratingSummary } = require("../utils/helpers.js");
const { cloudinaryEnabled, deleteFromCloud, MAX_FILES } = require("../cloudConfig.js");
const { refreshListingGeometry } = require("../utils/geocode.js");

const { demoFields, visibleTo } = require("../utils/demo.js");

const PAGE_SIZE = 12; // ek page pe kitni listings

// ---------- Helpers ----------

// Form ke "image URLs" textarea se valid http(s) URLs nikaalo (ek line me ek)
function parseImageUrls(text) {
  return String(text || "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => {
      try {
        const u = new URL(s);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch (e) {
        return false;
      }
    })
    .map((url) => ({ url, filename: "url" }));
}

// Upload hui files ko image objects me badlo. Cloudinary off hai to files ignore (memory me thi).
function uploadedImages(req) {
  // Demo me files Cloudinary pe jaati hi nahi (routes/listing.js), isliye unhe ignore karo
  if (!cloudinaryEnabled || req.user.isDemo || !Array.isArray(req.files)) return [];
  return req.files.map((f) => ({ url: f.path, filename: f.filename }));
}

// Agar Cloudinary off hai aur user ne phir bhi file choose ki, to clear message do
function warnIfUploadsIgnored(req) {
  if (!cloudinaryEnabled && Array.isArray(req.files) && req.files.length) {
    req.flash(
      "error",
      "Photo uploads are turned off on this server (Cloudinary not configured). Paste image URLs instead."
    );
  }
}

// Validation fail hone pe jo files Cloudinary pe chali gayi thi unhe hata do
async function cleanupUploads(req) {
  await deleteFromCloud(uploadedImages(req).map((i) => i.filename));
}

// Index page ke filters ko Mongo $match me badlo
function buildMatch(filters) {
  const match = {};
  if (filters.category) match.category = filters.category;
  if (filters.q) {
    const rx = new RegExp(escapeRegex(filters.q), "i");
    match.$or = [
      { title: rx },
      { location: rx },
      { city: rx },
      { state: rx },
      { country: rx },
    ];
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    match.price = {};
    if (filters.minPrice !== undefined) match.price.$gte = filters.minPrice;
    if (filters.maxPrice !== undefined) match.price.$lte = filters.maxPrice;
  }
  return match;
}

const SORTS = {
  recommended: { reviewCount: -1, avgRating: -1, _id: 1 },
  newest: { _id: -1 },
  "price-asc": { price: 1, _id: 1 },
  "price-desc": { price: -1, _id: 1 },
  rating: { avgRating: -1, reviewCount: -1, _id: 1 },
};

// ---------- Routes ----------

// GET /listings — search + category + price range + sort + pagination, sab ek aggregation me
module.exports.index = async (req, res) => {
  // Galat query values (jaise ?page=abc) ko chupchaap ignore karo, crash nahi
  // Har param alag se check — ek galat param baaki filters ko kharab na kare
  const valid = {};
  for (const [key, val] of Object.entries(req.query)) {
    if (typeof val !== "string") continue; // ?q[]=x jaise arrays ignore
    const { error, value } = listingQuerySchema.validate({ [key]: val }, { stripUnknown: true });
    if (!error && value[key] !== undefined) valid[key] = value[key];
  }

  const num = (v) => (v === "" || v === undefined || v === null ? undefined : Number(v));
  const filters = {
    q: valid.q || valid.city || "", // purana ?city= search bhi chalega
    category: valid.category || valid.filter || "",
    minPrice: num(valid.minPrice),
    maxPrice: num(valid.maxPrice),
    sort: valid.sort || "recommended",
    page: num(valid.page) || 1,
  };
  // min > max diya to dono swap kar do
  if (filters.minPrice !== undefined && filters.maxPrice !== undefined && filters.minPrice > filters.maxPrice) {
    [filters.minPrice, filters.maxPrice] = [filters.maxPrice, filters.minPrice];
  }

  const [result] = await Listing.aggregate([
    { $match: { $and: [buildMatch(filters), visibleTo(req.user, "owner")] } },
    // Har listing ki average rating aur review count reviews collection se nikaalo
    {
      $lookup: {
        from: "reviews",
        localField: "reviews",
        foreignField: "_id",
        pipeline: [{ $match: visibleTo(req.user, "author") }, { $project: { rating: 1 } }],
        as: "reviewDocs",
      },
    },
    {
      $addFields: {
        reviewCount: { $size: "$reviewDocs" },
        avgRating: { $ifNull: [{ $avg: "$reviewDocs.rating" }, 0] },
      },
    },
    { $project: { reviewDocs: 0, description: 0, reviews: 0 } },
    {
      $facet: {
        items: [
          { $sort: SORTS[filters.sort] },
          { $skip: (filters.page - 1) * PAGE_SIZE },
          { $limit: PAGE_SIZE },
        ],
        total: [{ $count: "n" }],
        priceStats: [{ $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" } } }],
      },
    },
  ]);

  const total = result.total.length ? result.total[0].n : 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Page number range se bahar ho to last page pe bhejo
  if (filters.page > totalPages && total > 0) {
    const qs = new URLSearchParams({ ...req.query, page: totalPages });
    return res.redirect(`/listings?${qs}`);
  }

  const wishlistIds = req.user ? (req.user.wishlist || []).map(String) : [];

  res.render("listings/index.ejs", {
    pageTitle: filters.q ? `Stays matching “${filters.q}”` : "Find your next stay",
    allListings: result.items,
    filters,
    total,
    totalPages,
    categories: CATEGORIES,
    wishlistIds,
  });
};

module.exports.renderNewForm = (req, res) => {
  res.render("listings/new.ejs", {
    pageTitle: "List your space",
    values: {},
    categories: CATEGORIES,
    cloudinaryEnabled: cloudinaryEnabled && !req.user.isDemo,
    maxFiles: MAX_FILES,
  });
};

// GET /listings/:id — details, gallery, reviews summary, map
module.exports.showListing = async (req, res) => {
  const { id } = req.params;
  // Doosre visitor ki demo listing/review yahan nahi dikhni chahiye
  const listing = await Listing.findOne({ _id: id, ...visibleTo(req.user, "owner") })
    .populate({ path: "reviews", match: visibleTo(req.user, "author"), populate: { path: "author", select: "username" } })
    .populate("owner", "username createdAt");
  if (!listing) {
    // Pehle yahan `return` missing tha — redirect ke baad bhi render chalta aur app crash hoti thi
    req.flash("error", "The listing you requested doesn't exist");
    return res.redirect("/listings");
  }

  // Coordinates abhi tak nahi hain to background me geocode kar lo (agli visit pe map dikh jayega).
  // Fail hua tha to 1 din tak dobara try mat karo.
  const hasGeo = listing.geometry && Number.isFinite(listing.geometry.lat);
  const recentlyFailed =
    listing.geocodeFailedAt && Date.now() - listing.geocodeFailedAt.getTime() < 24 * 3600 * 1000;
  if (!hasGeo && !recentlyFailed) {
    refreshListingGeometry(listing); // await nahi kiya — page turant khulega
  }

  // Newest reviews pehle
  const reviews = [...listing.reviews].filter(Boolean).sort((a, b) => (b.date || 0) - (a.date || 0));
  const summary = ratingSummary(reviews);
  const isOwner = Boolean(req.user && listing.owner && listing.owner._id.equals(req.user._id));
  const hasReviewed = Boolean(
    req.user && reviews.some((r) => r.author && r.author._id.equals(req.user._id))
  );
  const inWishlist = Boolean(req.user && (req.user.wishlist || []).some((w) => w.equals(listing._id)));

  // "More stays like this" — same category ki 3 aur listings
  const similar = await Listing.find({ category: listing.category, _id: { $ne: listing._id }, demoExpiresAt: null })
    .select("title image images price city country location")
    .limit(3)
    .lean();

  res.render("listings/show.ejs", {
    pageTitle: listing.title,
    listing,
    images: listingImages(listing),
    reviews,
    summary,
    isOwner,
    hasReviewed,
    inWishlist,
    similar,
    useMap: true, // layout sirf isi page pe Leaflet load karega
  });
};

// POST /listings — nayi listing
module.exports.createListing = async (req, res) => {
  if (res.locals.validationError) {
    await cleanupUploads(req);
    return res.status(400).render("listings/new.ejs", {
      pageTitle: "List your space",
      values: res.locals.formValues,
      formError: res.locals.validationError,
      categories: CATEGORIES,
      cloudinaryEnabled: cloudinaryEnabled && !req.user.isDemo,
      maxFiles: MAX_FILES,
    });
  }
  warnIfUploadsIgnored(req);

  const { imageUrls, ...data } = req.body.listing;
  const listing = new Listing({ ...data, ...demoFields(req.user) });
  // Pehle `req.file.path` seedha use hota tha — file na ho to crash. Ab uploads + URLs dono, warna placeholder.
  const imgs = [...uploadedImages(req), ...parseImageUrls(imageUrls)].slice(0, MAX_FILES);
  if (imgs.length) {
    listing.image = imgs[0];
    listing.images = imgs.slice(1);
  }
  listing.owner = req.user._id;
  await listing.save();
  refreshListingGeometry(listing); // map coordinates background me

  req.flash("success", req.user.isDemo ? "Listing created! Only you can see it in the demo." : "Your listing is live! 🎉");
  res.redirect(`/listings/${listing._id}`);
};

// GET /listings/:id/edit
module.exports.renderEditForm = async (req, res) => {
  const listing = res.locals.listingDoc; // isOwner middleware ne already load kar diya
  res.render("listings/edit.ejs", {
    pageTitle: `Edit · ${listing.title}`,
    listing,
    values: listing,
    images: listing.image || (listing.images && listing.images.length) ? listingImages(listing) : [],
    categories: CATEGORIES,
    cloudinaryEnabled: cloudinaryEnabled && !req.user.isDemo,
    maxFiles: MAX_FILES,
  });
};

// PUT /listings/:id
module.exports.updateListing = async (req, res) => {
  const listing = res.locals.listingDoc;
  const hasRealImages = listing.image || (listing.images && listing.images.length);

  if (res.locals.validationError) {
    await cleanupUploads(req);
    return res.status(400).render("listings/edit.ejs", {
      pageTitle: `Edit · ${listing.title}`,
      listing,
      values: { ...listing.toObject(), ...res.locals.formValues },
      images: hasRealImages ? listingImages(listing) : [],
      formError: res.locals.validationError,
      categories: CATEGORIES,
      cloudinaryEnabled: cloudinaryEnabled && !req.user.isDemo,
      maxFiles: MAX_FILES,
    });
  }
  warnIfUploadsIgnored(req);

  const { imageUrls, ...data } = req.body.listing;
  const locationChanged = ["location", "city", "state", "country"].some(
    (k) => (listing[k] || "") !== (data[k] || "")
  );
  listing.set(data);

  // Gallery manage karo: jo images "remove" tick hui unhe hatao, nayi images end me jodo
  let toDelete = req.body.deleteImages || [];
  if (!Array.isArray(toDelete)) toDelete = [toDelete];
  const current = hasRealImages ? listingImages(listing).map((i) => ({ url: i.url, filename: i.filename })) : [];
  const kept = current.filter((img) => !toDelete.includes(img.url));
  const removed = current.filter((img) => toDelete.includes(img.url));
  const all = [...kept, ...uploadedImages(req), ...parseImageUrls(imageUrls)].slice(0, MAX_FILES);
  listing.image = all[0] || undefined;
  listing.images = all.slice(1);

  if (locationChanged) {
    listing.geometry = undefined;
    listing.geocodeFailedAt = undefined;
  }
  await listing.save(); // save() se mongoose validators bhi chalte hain (findByIdAndUpdate me nahi chalte the)
  deleteFromCloud(removed.map((i) => i.filename));
  if (locationChanged) refreshListingGeometry(listing);

  req.flash("success", "Listing updated");
  res.redirect(`/listings/${listing._id}`);
};

// DELETE /listings/:id
module.exports.destroyListing = async (req, res) => {
  const listing = await Listing.findByIdAndDelete(req.params.id); // reviews post-hook me delete hote hain
  if (listing) {
    // Sabki wishlist se bhi hata do, aur Cloudinary images bhi
    await User.updateMany({ wishlist: listing._id }, { $pull: { wishlist: listing._id } });
    deleteFromCloud(listingImages(listing).map((i) => i.filename));
  }
  req.flash("success", "Listing deleted");
  res.redirect("/my-listings");
};

// GET /my-listings — logged-in host ki apni listings
module.exports.myListings = async (req, res) => {
  const listings = await Listing.aggregate([
    { $match: { owner: new mongoose.Types.ObjectId(String(req.user._id)) } },
    {
      $lookup: {
        from: "reviews",
        localField: "reviews",
        foreignField: "_id",
        pipeline: [{ $match: visibleTo(req.user, "author") }, { $project: { rating: 1 } }],
        as: "reviewDocs",
      },
    },
    {
      $addFields: {
        reviewCount: { $size: "$reviewDocs" },
        avgRating: { $ifNull: [{ $avg: "$reviewDocs.rating" }, 0] },
      },
    },
    { $project: { reviewDocs: 0 } },
    { $sort: { _id: -1 } },
  ]);
  res.render("users/my-listings.ejs", { pageTitle: "My listings", listings });
};
