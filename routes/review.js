const express = require("express");
// mergeParams: parent route ka :id (listing id) yahan bhi milega
const router = express.Router({ mergeParams: true });
const wrapAsync = require("../utils/wrapAsync.js");
const { validateReview, isLoggedIn, isReviewAuthor, validateId } = require("../middleware.js");
const reviewController = require("../controllers/reviews.js");

router.post("/", validateId("id"), isLoggedIn, validateReview, wrapAsync(reviewController.createReview));

router.delete(
  "/:reviewId",
  validateId("id", "reviewId"),
  isLoggedIn,
  wrapAsync(isReviewAuthor),
  wrapAsync(reviewController.destroyReview)
);

module.exports = router;
