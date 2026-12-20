'use strict';

/**
 * Horodatage au format du sujet : "2026-02-20T10:30:00"
 * (ISO 8601, heure locale, sans millisecondes ni fuseau).
 */
function timestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}` +
    `T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`
  );
}

/** Erreur applicative portant un code HTTP. */
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const badRequest = (msg, details) => new ApiError(400, msg, details);
const notFound = (msg = 'Cours non trouvé') => new ApiError(404, msg);

/**
 * Corps d'erreur JSON standard (Partie 4) :
 * { "error": "...", "timestamp": "..." } + "details" facultatif.
 */
function errorBody(message, details) {
  const body = { error: message, timestamp: timestamp() };
  if (details && details.length) body.details = details;
  return body;
}

module.exports = { ApiError, badRequest, notFound, errorBody, timestamp };
