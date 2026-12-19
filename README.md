# WanderLust

Live: https://wonderlust-jq4y.onrender.com

WanderLust is an Airbnb-style room renting platform: browse unique stays, filter and search them, save favourites, review places you've stayed at and list your own space.

## Features

- **Explore**: category chips, search by title / area / city / state / country, price range, sort (recommended, top rated, price, newest), pagination
- **"Total after taxes" toggle** (18% GST), remembered across visits
- **Listing page**: photo gallery with lightbox, host card, nights × price calculator, OpenStreetMap map (coordinates geocoded once on the server and cached), similar stays
- **Reviews**: 1–5 stars, average rating and per-star breakdown, one review per guest, hosts can't review their own listing
- **Wishlist** (heart button, works without page reload) and **My listings** host dashboard
- **Multiple photos per listing**: Cloudinary uploads (max 5, 5 MB each) or pasted image links; a placeholder is used if neither is given
- **Accounts**: sign up / log in / log out with Passport, plus **forgot password** by email (single-use link, valid 30 minutes)
- **Dark / light mode**, fully responsive (320px phones up to large desktops)
- **Security**: only owners can edit/delete their listings and reviews (checked on the server), Joi validation, helmet + CSP, rate-limited auth routes, secure session cookies in production

## Tech stack

Node.js, Express, EJS (ejs-mate), MongoDB + Mongoose, Passport (passport-local-mongoose), connect-mongo sessions, Joi, Multer + Cloudinary, Leaflet + OpenStreetMap, Nodemailer. The CSS is hand-written; there is no frontend build step.

## Run locally

```bash
git clone https://github.com/parmanand-ray/wonderLust.git
cd wonderLust
npm install
cp .env.example .env     # fill in the values (see the comments in the file)
npm run seed             # optional: demo data + users "demo" / "traveller"
npm run dev              # http://localhost:8080
```

`MONGODB_URI` is optional locally (it defaults to `mongodb://127.0.0.1:27017/wanderlust`). To seed a remote database, run `npm run seed -- --yes`. This **deletes all listings and reviews** first.

## Deploying on Render

- Build command: `npm install`
- Start command: `npm start`
- Environment: `NODE_ENV=production`, `MONGODB_URI`, `SECRET`, `APP_URL`, plus the optional `CLOUD_NAME`, `CLOUD_API_KEY`, `CLOUD_API_SECRET` and `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
- MongoDB Atlas → Network Access → allow `0.0.0.0/0` so Render can connect

## Routes

| Method | Path | What |
| --- | --- | --- |
| GET | `/listings` | Explore (`q`, `category`, `minPrice`, `maxPrice`, `sort`, `page`) |
| GET/POST | `/listings/new`, `/listings` | Create a listing |
| GET/PUT/DELETE | `/listings/:id` | Show / update / delete (owner only) |
| GET | `/listings/:id/edit` | Edit form (owner only) |
| POST/DELETE | `/listings/:id/reviews[/:reviewId]` | Add / delete a review |
| GET/POST | `/signup`, `/login`; POST `/logout` | Auth |
| GET/POST | `/forgot`, `/reset-password/:token` | Forgot / reset password |
| GET | `/wishlist`, POST `/wishlist/:id` | Wishlist |
| GET | `/my-listings` | Host dashboard |
