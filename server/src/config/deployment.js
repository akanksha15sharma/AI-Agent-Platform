// Validate deployment settings without including supplied values in errors.
export function deploymentSettings(source) {
  const production = source.NODE_ENV === 'production';
  const rawOrigins = source.CLIENT_URL ?? (production ? '' : 'http://localhost:5174');
  const origins = rawOrigins.split(',').map((value) => value.trim().replace(/\/$/, '')).filter(Boolean);
  if (!origins.length || origins.some((value) => {
    try { const url = new URL(value); return url.origin !== value || !['https:', 'http:'].includes(url.protocol) || (production && url.protocol !== 'https:'); }
    catch { return true; }
  })) throw new Error('CLIENT_URL must contain exact frontend origins; production requires HTTPS.');
  const sameSite = source.COOKIE_SAME_SITE ?? (production ? 'none' : 'strict');
  if (!['strict', 'lax', 'none'].includes(sameSite) || (sameSite === 'none' && !production)) throw new Error('COOKIE_SAME_SITE must be strict, lax, or none; none requires production HTTPS.');
  const proxyHops = Number(source.TRUST_PROXY_HOPS ?? (production ? 1 : 0));
  if (!Number.isSafeInteger(proxyHops) || proxyHops < 0 || proxyHops > 10) throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 10.');
  const port = Number(source.PORT ?? 5001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
  if (production && (!source.MONGODB_URI?.trim() || !source.GEMINI_API_KEY?.trim())) throw new Error('Production requires server-side MONGODB_URI and GEMINI_API_KEY.');
  return { clientOrigins: [...new Set(origins)], cookieSameSite: sameSite, trustProxyHops: proxyHops, port };
}
