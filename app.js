// Local development me .env file se variables load karo (Render pe dashboard ke env vars use hote hain)
if (process.env.NODE_ENV !== "production") {
  require("dotenv").config({ quiet: true });
}

const crypto = require("crypto");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const flash = require("connect-flash");
const helmet = require("helmet");
const passport = require("passport");
const LocalStrategy = require("passport-local");

const User = require("./models/user.js");
const ExpressError = require("./utils/ExpressError.js");
const helpers = require("./utils/helpers.js");
const { CATEGORIES, categoryLabel } = require("./utils/categories.js");
const { sanitize } = require("./middleware.js");

const listingsRoutes = require("./routes/listing.js");
const reviewRoutes = require("./routes/review.js");
const userRoutes = require("./routes/user.js");
const staticRoutes = require("./routes/static.js");

const isProd = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 8080; // Render apna PORT khud deta hai
// MONGODB_URI na ho to local Mongo (sirf development ke liye)
const dbUrl = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/wanderlust";

// Session secret env se — production me na ho to warning (random secret se har restart pe sab logout ho jaayenge)
let SECRET = process.env.SECRET;
if (!SECRET) {
  SECRET = crypto.randomBytes(32).toString("hex");
  console.warn("[config] SECRET env var missing — using a random secret (sessions reset on every restart).");
}

const app = express();

// Render ek proxy ke peeche chalta hai — iske bina secure cookies aur rate-limit ka IP galat hoga
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Har request ke liye ek nonce — sirf hamari apni inline <script nonce> chalengi (XSS se bachav)
app.use((req, res, next) => {
  res.locals.cspNonce = crypto.randomBytes(16).toString("base64");
  next();
});

// Security headers (helmet). CSP me sirf wahi CDNs allowed hain jo hum sach me use karte hain.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "script-src": ["'self'", (req, res) => `'nonce-${res.locals.cspNonce}'`],
        "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
        // Listing images kisi bhi https URL se aa sakti hain (Cloudinary, Unsplash, user ke URLs) + OSM map tiles
        "img-src": ["'self'", "data:", "blob:", "https:"],
        "connect-src": ["'self'"],
        "upgrade-insecure-requests": isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false, // bahar ki images (Unsplash etc.) block na hon
  })
);

app.use(express.static(path.join(__dirname, "public"), { maxAge: isProd ? "7d" : 0 }));
// Leaflet (map library) node_modules se serve — CDN ki zaroorat nahi
app.use("/vendor/leaflet", express.static(path.join(__dirname, "node_modules/leaflet/dist"), { maxAge: "30d" }));

app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(express.json({ limit: "20kb" }));
app.use(methodOverride("_method"));
app.use(sanitize);

// ---------- Database + Sessions ----------
// Pehle mongoose.connect() ka promise await nahi hota tha aur errors chupchaap log hote the
const dbReady = mongoose.connect(dbUrl, { serverSelectionTimeoutMS: 10000 });

const store = MongoStore.create({
  clientPromise: dbReady.then((m) => m.connection.getClient()),
  crypto: { secret: SECRET },
  touchAfter: 24 * 3600, // session ko din me ek hi baar update karo
});
// Pehle yahan `err` parameter missing tha — error aate hi ReferenceError se app crash hoti
store.on("error", (err) => console.error("[session store] error:", err.message));

app.use(
  session({
    store,
    name: "wl.sid",
    secret: SECRET,
    resave: false,
    saveUninitialized: false, // khali sessions DB me save mat karo
    cookie: {
      // Pehle `expires: Date.now() + ...` tha — woh server start pe ek hi baar calculate hota tha (bug)
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true, // JS se cookie read nahi hogi
      sameSite: "lax", // doosri sites se POST pe cookie nahi jayegi (CSRF protection)
      secure: isProd, // production (HTTPS) me hi cookie bhejo
    },
  })
);
app.use(flash()); // flash ko session ke BAAD lagana zaroori hai

app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// Har view me ye variables available rahenge
app.use((req, res, next) => {
  // Flash tabhi padho jab session me kuch ho — warna har anonymous visitor ke liye khali session ban jaata
  const hasFlash = req.session && req.session.flash;
  res.locals.success = hasFlash ? req.flash("success") : [];
  res.locals.error = hasFlash ? req.flash("error") : [];
  res.locals.currUser = req.user || null;
  res.locals.currentPath = req.path;
  res.locals.h = helpers;
  res.locals.CATEGORIES = CATEGORIES;
  res.locals.categoryLabel = categoryLabel;
  res.locals.pageTitle = "WanderLust";
  next();
});

// ---------- Routes ----------
app.get("/", (req, res) => res.redirect("/listings"));
app.get("/healthz", (req, res) => res.json({ ok: mongoose.connection.readyState === 1 }));
app.use("/listings", listingsRoutes);
app.use("/listings/:id/reviews", reviewRoutes);
app.use("/", userRoutes);
app.use("/", staticRoutes);

// 404 — koi bhi route match nahi hua
app.all("*", (req, res, next) => {
  next(new ExpressError(404, "We couldn't find the page you were looking for."));
});

// Central error handler — har error yahin aata hai aur ek sundar error page dikhta hai
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  // Multer (upload) errors: file badi hai / galat type — form pe wapas bhejo
  if (err && err.name === "MulterError") {
    const msg =
      err.code === "LIMIT_FILE_SIZE"
        ? "Each photo must be smaller than 5 MB"
        : err.code === "LIMIT_FILE_COUNT"
        ? "You can upload up to 5 photos"
        : err.message || "Upload failed";
    req.flash("error", msg);
    return res.redirect(helpers.safeBackUrl(req, "/listings"));
  }

  let status = Number(err && err.status) || 500;
  let message = (err && err.message) || "Something went wrong";
  if (err && err.name === "CastError") {
    status = 404;
    message = "We couldn't find that page.";
  }
  if (status >= 500) {
    console.error(err);
    // Production me andar ki details user ko mat dikhao
    if (isProd) message = "Something went wrong on our side. Please try again in a moment.";
  }
  res.status(status).render("listings/error.ejs", { pageTitle: status === 404 ? "Not found" : "Error", status, message });
});

// ---------- Start ----------
// DB connect hone ke baad hi server start — connect fail ho to clear message ke saath exit (Render restart karega)
if (require.main === module) {
  dbReady
    .then(() => {
      console.log("Connected to MongoDB");
      app.listen(PORT, () => console.log(`WanderLust running on http://localhost:${PORT}`));
    })
    .catch((err) => {
      console.error("MongoDB connection failed:", err.message);
      console.error("Check MONGODB_URI and (for Atlas) Network Access → allow 0.0.0.0/0 for Render.");
      process.exit(1);
    });
}

module.exports = app;
