import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import zlib from "node:zlib";
import { checkUrl, isPublicAddress, UnsafeUrl as FetchRefused } from "./url-safety";

export { FetchRefused };

// Server-side fetcher for conference pages (SDS 3.2, SCRUM-36). Only public
// http(s) sites: every hop's address is checked as the socket connects, so a
// DNS answer that changes between the check and the request (rebinding) can't
// reach a private network. Redirects are followed by hand and re-checked.

export const FETCH_LIMITS = {
  timeoutMs: 8000,
  maxRedirects: 3,
  maxBytes: 2_000_000,
} as const;

export type FetchedPage = {
  /** The URL the page was finally read from, after redirects. */
  url: string;
  status: number;
  contentType: string;
  html: string;
  /** Whether the body was cut at maxBytes. */
  truncated: boolean;
  redirects: string[];
};

/** A dns.lookup that refuses private, loopback and other non-public answers. */
const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as LookupAddress[];
    const blocked = list.find((a) => !isPublicAddress(a.address));
    if (blocked || list.length === 0) {
      return callback(new FetchRefused(`${hostname} points to a private or reserved address.`), "", 0);
    }
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

function requestOnce(target: URL, signal: AbortSignal) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; truncated: boolean }>(
    (resolve, reject) => {
      const client = target.protocol === "https:" ? https : http;
      const req = client.request(
        target,
        {
          method: "GET",
          lookup: publicOnlyLookup,
          signal,
          headers: {
            "user-agent": "CCSE-CIPP/1.0 (conference catalog; +https://swe-capstone-project.vercel.app)",
            accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
            "accept-encoding": "gzip, deflate, br",
            "accept-language": "en",
          },
        },
        (res) => {
          const status = res.statusCode ?? 0;
          // Redirect bodies are irrelevant; don't read them.
          if (status >= 300 && status < 400) {
            res.resume();
            return resolve({ status, headers: res.headers, body: Buffer.alloc(0), truncated: false });
          }
          const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
          const stream =
            encoding === "gzip"
              ? res.pipe(zlib.createGunzip())
              : encoding === "deflate"
                ? res.pipe(zlib.createInflate())
                : encoding === "br"
                  ? res.pipe(zlib.createBrotliDecompress())
                  : res;
          const chunks: Buffer[] = [];
          let size = 0;
          let truncated = false;
          stream.on("data", (chunk: Buffer) => {
            if (truncated) return;
            size += chunk.length;
            if (size > FETCH_LIMITS.maxBytes) {
              chunks.push(chunk.subarray(0, chunk.length - (size - FETCH_LIMITS.maxBytes)));
              truncated = true;
              req.destroy();
              resolve({ status, headers: res.headers, body: Buffer.concat(chunks), truncated });
              return;
            }
            chunks.push(chunk);
          });
          stream.on("end", () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks), truncated }));
          stream.on("error", (e) => (truncated ? undefined : reject(e)));
        },
      );
      req.on("error", reject);
      req.end();
    },
  );
}

/** Fetch a public conference page. Throws FetchRefused with a readable reason. */
export async function fetchConferencePage(rawUrl: string): Promise<FetchedPage> {
  let target = checkUrl(rawUrl);
  const redirects: string[] = [];
  const signal = AbortSignal.timeout(FETCH_LIMITS.timeoutMs);

  for (;;) {
    let res;
    try {
      res = await requestOnce(target, signal);
    } catch (err) {
      if (err instanceof FetchRefused) throw err;
      if (signal.aborted) throw new FetchRefused(`${target.host} took longer than ${FETCH_LIMITS.timeoutMs / 1000} seconds to answer.`);
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ENOTFOUND") throw new FetchRefused(`${target.host} doesn't exist (no DNS record).`);
      throw new FetchRefused(`Couldn't reach ${target.host}${code ? ` (${code})` : ""}.`);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.location;
      if (!location) throw new FetchRefused(`${target.host} sent a redirect without a destination.`);
      if (redirects.length >= FETCH_LIMITS.maxRedirects) {
        throw new FetchRefused(`${rawUrl} redirected more than ${FETCH_LIMITS.maxRedirects} times.`);
      }
      target = checkUrl(new URL(location, target).toString());
      redirects.push(target.toString());
      continue;
    }

    if (res.status >= 400) throw new FetchRefused(`${target.host} answered with HTTP ${res.status}.`);
    const contentType = String(res.headers["content-type"] ?? "");
    if (contentType && !/html|xml/i.test(contentType)) {
      throw new FetchRefused(`${target.toString()} isn't a web page (${contentType.split(";")[0]}).`);
    }
    const charset = /charset=([\w-]+)/i.exec(contentType)?.[1]?.toLowerCase();
    let html: string;
    try {
      html = new TextDecoder(charset ?? "utf-8").decode(res.body);
    } catch {
      html = new TextDecoder("utf-8").decode(res.body);
    }
    return { url: target.toString(), status: res.status, contentType, html, truncated: res.truncated, redirects };
  }
}
