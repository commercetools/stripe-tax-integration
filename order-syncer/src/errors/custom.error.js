class CustomError extends Error {
  constructor(statusCode, message, errors, reason) {
    super(message);
    this.statusCode = statusCode;
    this.message = message;
    if (errors) {
      this.errors = errors;
    }
    if (reason) {
      this.reason = reason;
    }
  }
}
export default CustomError;
