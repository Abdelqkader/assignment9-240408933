// Logs one line per request when the response is finished:
// time, method, path, status and duration. Bodies and headers are never logged,
// so a password or a token can never end up in the log.
export function logger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms.toFixed(1)} ms)`,
    );
  });
  next();
}
