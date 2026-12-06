export function notFoundMiddleware(req, res) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorMiddleware(err, req, res, _next) {
  const statusCode = err.statusCode || (err.name === "ValidationError" ? 400 : 500);
  const message = err.message || "Internal server error.";

  if (process.env.NODE_ENV !== "production") {
    console.error(`[API Error] ${req.method} ${req.originalUrl}:`, message);
  }

  res.status(statusCode).json({
    message,
    ...(process.env.NODE_ENV !== "production" ? { type: err.name || "Error" } : {}),
  });
}
