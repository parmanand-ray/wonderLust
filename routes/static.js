const express = require("express");
const router = express.Router();

router.get("/privacy", (req, res) => res.render("static/privacy.ejs", { pageTitle: "Privacy" }));
router.get("/terms", (req, res) => res.render("static/term.ejs", { pageTitle: "Terms" }));
// Purana link /term bhi chalta rahe
router.get("/term", (req, res) => res.redirect(301, "/terms"));

module.exports = router;
