const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const { demoFields, visibleTo } = require("../utils/demo.js");

// POST /listings/:id/reviews
module.exports.createReview = async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, ...visibleTo(req.user, "owner") }).populate("reviews", "author");
  if (!listing) {
    req.flash("error", "That listing doesn't exist anymore");
    return res.redirect("/listings");
  }
  // Host apni hi listing ko review nahi kar sakta
  if (listing.owner && listing.owner.equals(req.user._id)) {
    req.flash("error", "You can't review your own listing");
    return res.redirect(`/listings/${listing._id}`);
  }
  // Ek user ek listing pe ek hi review — rating fake na ho
  if (listing.reviews.some((r) => r && r.author && r.author.equals(req.user._id))) {
    req.flash("error", "You have already reviewed this stay. Delete your old review to write a new one.");
    return res.redirect(`/listings/${listing._id}#reviews`);
  }
  const review = new Review({ ...req.body.review, ...demoFields(req.user) });
  review.author = req.user._id;
  await review.save();
  // $push atomic hai — listing.save() ki jagah taaki doosre fields touch na hon
  await Listing.updateOne({ _id: listing._id }, { $push: { reviews: review._id } });
  req.flash("success", "Thanks for your review!");
  res.redirect(`/listings/${listing._id}#reviews`);
};

// DELETE /listings/:id/reviews/:reviewId
module.exports.destroyReview = async (req, res) => {
  const { id, reviewId } = req.params;
  await Listing.findByIdAndUpdate(id, { $pull: { reviews: reviewId } });
  await Review.findByIdAndDelete(reviewId);
  req.flash("success", "Review deleted");
  res.redirect(`/listings/${id}#reviews`);
};
