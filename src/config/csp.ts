/**
 * Content-Security-Policy injected as a <meta> tag into the production build only
 * (the Vite dev server needs inline scripts for HMR). It enforces SPEC §9 "no external
 * network requests at runtime" in the browser itself. GitHub Pages cannot send response
 * headers, which is why this is a meta tag (frame-ancestors/report-uri do not work there).
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
