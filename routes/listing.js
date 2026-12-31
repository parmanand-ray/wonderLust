const express = require("express");
const multer = require("multer");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn, isOwner, validateListing, validateId } = require("../middleware.js");
const listingController = require("../controllers/listings.js");
const { upload, MAX_FILES } = require("../cloudConfig.js");

// Multiple photos ek saath (max 5) — field name form me "images" hai
const uploadToCloud = upload.array("images", MAX_FILES);
// Demo user ki files Cloudinary pe nahi jaati — sirf form ke text fields padho, files phenk do
const discardFiles = multer({ limits: { fields: 40 }, fileFilter: (req, file, cb) => cb(null, false) }).any();
const uploadImages = (req, res, next) => (req.user.isDemo ? discardFiles : uploadToCloud)(req, res, next);

router
  .route("/")
  .get(wrapAsync(listingController.index))
  .post(isLoggedIn, uploadImages, validateListing, wrapAsync(listingController.createListing));

// "/new" ko "/:id" se pehle rakhna zaroori hai, warna "new" ko id samjha jayega
router.get("/new", isLoggedIn, listingController.renderNewForm);

router
  .route("/:id")
  .all(validateId("id"))
  .get(wrapAsync(listingController.showListing))
  // isOwner pehle — doosre user ki files upload hi na hon
  .put(isLoggedIn, wrapAsync(isOwner), uploadImages, validateListing, wrapAsync(listingController.updateListing))
  .delete(isLoggedIn, wrapAsync(isOwner), wrapAsync(listingController.destroyListing));

router.get("/:id/edit", validateId("id"), isLoggedIn, wrapAsync(isOwner), wrapAsync(listingController.renderEditForm));

module.exports = router;
