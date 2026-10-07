import { isIP } from "node:net";

// Pure checks behind the conference page fetcher (SCRUM-36), kept apart so
// they can be unit tested without the network.

/** A URL the fetcher won't touch, or a fetch that failed; the message is shown to the user. */
export class UnsafeUrl extends Error {}

const BLOCKED_HOSTS = /(^|\.)(localhost|localdomain|local|internal|intranet|home\.arpa)$/i;

/** Parse and vet a URL before fetching it. Throws UnsafeUrl with a readable reason. */
export function checkUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new UnsafeUrl("That isn't a complete web address.");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new UnsafeUrl("Only http:// and https:// addresses can be checked.");
  if (u.username || u.password) throw new UnsafeUrl("Addresses with a username or password can't be checked.");
  if (u.port && u.port !== "80" && u.port !== "443") throw new UnsafeUrl("Only the standard web ports (80 and 443) can be checked.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (BLOCKED_HOSTS.test(host) || (!host.includes(".") && !isIP(host))) {
    throw new UnsafeUrl(`${host} isn't a public website.`);
  }
  if (isIP(host) && !isPublicAddress(host)) throw new UnsafeUrl(`${host} is a private or reserved address.`);
  u.hash = "";
  return u;
}

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((n, part) => (n << 8) + Number(part), 0) >>> 0;
}

// Non-public IPv4 ranges (RFC 6890 special-purpose registry and friends).
const BLOCKED_V4: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function isPublicV4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  return !BLOCKED_V4.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) >>> 0 === (ipv4ToInt(base) & mask) >>> 0;
  });
}

/** Expand an IPv6 address to its eight 16-bit groups. */
function ipv6Groups(ip: string): number[] {
  let addr = ip.toLowerCase().split("%")[0];
  // Trailing dotted IPv4 (::ffff:1.2.3.4) becomes two groups.
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(addr);
  if (v4) {
    const n = ipv4ToInt(v4[1]);
    addr = addr.slice(0, -v4[1].length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, tail] = addr.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const fill = addr.includes("::") ? Array(8 - h.length - t.length).fill("0") : [];
  return [...h, ...fill, ...t].map((g) => parseInt(g, 16) || 0);
}

function isPublicV6(ip: string): boolean {
  const g = ipv6Groups(ip);
  const allZeroUntil = (i: number) => g.slice(0, i).every((x) => x === 0);
  // ::, ::1
  if (allZeroUntil(7) && (g[7] === 0 || g[7] === 1)) return false;
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the IPv4 part.
  if (allZeroUntil(5) && (g[5] === 0xffff || g[5] === 0)) {
    return isPublicV4(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
  }
  // NAT64 well-known prefix 64:ff9b::/96 also embeds IPv4.
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return isPublicV4(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
  }
  if ((g[0] & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return false; // fe80::/10 link local
  if ((g[0] & 0xffc0) === 0xfec0) return false; // fec0::/10 site local (deprecated)
  if ((g[0] & 0xff00) === 0xff00) return false; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation
  if (g[0] === 0x2002) return false; // 6to4 can tunnel to private IPv4
  if (g[0] === 0x2001 && g[1] === 0) return false; // Teredo
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return false; // 100::/64 discard-only
  return true;
}

/** True only for globally routable unicast addresses. */
export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip.split("%")[0]);
  if (family === 4) return isPublicV4(ip);
  if (family === 6) return isPublicV6(ip);
  return false;
}
