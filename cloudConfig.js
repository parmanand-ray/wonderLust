// Image upload setup — Cloudinary keys ho to wahan upload, warna uploads band (URL / placeholder use hoga)
const cloudinary = require("cloudinary").v2;
const multer = require("multer");

const cloudinaryEnabled = Boolean(
  process.env.CLOUD_NAME && process.env.CLOUD_API_KEY && process.env.CLOUD_API_SECRET
);

if (cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.CLOUD_API_KEY,
    api_secret: process.env.CLOUD_API_SECRET,
    secure: true,
  });
} else {
  console.warn("[cloudinary] CLOUD_* env vars missing — file uploads disabled, image URLs / placeholder use honge.");
}

const FOLDER = process.env.CLOUD_FOLDER || "wonderlust_DEV";
const MAX_FILES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per image
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Chhota custom multer storage engine — file ko seedha Cloudinary pe stream kar deta hai.
// (multer-storage-cloudinary package purane cloudinary v1 pe atka tha jisme security issue hai, isliye hataya)
const cloudinaryStorage = {
  _handleFile(req, file, cb) {
    const stream = cloudinary.uploader.upload_stream(
      { folder: FOLDER, resource_type: "image", allowed_formats: ["jpg", "jpeg", "png", "webp"] },
      (err, result) => {
        if (err) return cb(err);
        cb(null, { path: result.secure_url, filename: result.public_id, size: result.bytes });
      }
    );
    file.stream.pipe(stream);
  },
  _removeFile(req, file, cb) {
    cloudinary.uploader.destroy(file.filename).then(() => cb(null), cb);
  },
};

// Cloudinary nahi hai to files memory me aayengi aur controller unhe ignore karke user ko bata dega
const storage = cloudinaryEnabled ? cloudinaryStorage : multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES, fields: 40 },
  fileFilter(req, file, cb) {
    // Sirf images allow — .exe ya .html upload nahi hoga
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      const err = new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname);
      err.message = "Only JPG, PNG or WEBP images are allowed";
      return cb(err);
    }
    cb(null, true);
  },
});

// Cloudinary se image delete (best-effort — fail ho to bas log kar do)
async function deleteFromCloud(filenames) {
  if (!cloudinaryEnabled) return;
  for (const name of filenames) {
    if (!name || name === "url" || name === "listingimage" || name === "placeholder") continue;
    try {
      await cloudinary.uploader.destroy(name);
    } catch (e) {
      console.warn("[cloudinary] delete failed for", name, e.message);
    }
  }
}

module.exports = { cloudinary, upload, cloudinaryEnabled, deleteFromCloud, MAX_FILES, MAX_FILE_SIZE };
