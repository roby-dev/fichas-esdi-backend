/**
 * Ventana de tiempo en milisegundos compartida por los límites de peticiones.
 */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/**
 * Límite de intentos de inicio de sesión por cliente dentro de la ventana.
 */
export const LOGIN_RATE_LIMIT = { limit: 10, ttl: RATE_LIMIT_WINDOW_MS };

/**
 * Límite de marcaciones públicas de asistencia por cliente dentro de la ventana.
 */
export const SELF_SERVICE_RATE_LIMIT = { limit: 30, ttl: RATE_LIMIT_WINDOW_MS };
