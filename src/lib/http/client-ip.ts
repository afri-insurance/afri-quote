import { isIP } from "node:net";

/**
 * IP address of the visitor, or null if it is unknown.
 * On Vercel these headers are written by the platform: the visitor cannot
 * choose them. The first address of "x-forwarded-for" is the visitor's.
 */
export function readClientIp(headers: Pick<Headers, "get">): string | null {
  const candidates = [
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
  ];
  for (const candidate of candidates) {
    const ip = candidate?.trim();
    if (ip && isIP(ip) !== 0) return ip;
  }
  return null;
}
