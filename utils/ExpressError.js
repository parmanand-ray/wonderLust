// Custom error class — status code ke saath error throw karne ke liye
class ExpressError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = ExpressError;
