# IP Lookup — design

Date: 2026-12-01. Size: small change (one new tool folder, plus a deliberate exception to the offline rule). Binding parent spec: `2026-12-01-a-tools-design.md`.

## Intent

The owner wants to turn an IP address into useful information: where it is (country, region, city, coordinates, timezone) and who runs it (ISP, org, ASN). This is the kind of output ip-api.com gives. That data lives in third-party databases, so this is the first tool that needs the network.

## Goals

- Type or paste an IPv4 or IPv6 address and, **as you type, with no network**, see:
  - whether it's valid, and which version it is;
  - its canonical form (compressed IPv6, plain dotted IPv4);
  - its kind: public, private (RFC 1918 / ULA), loopback, link-local, CGNAT (100.64/10), multicast, documentation, or reserved/unspecified.
- A **Look up** button that fetches `https://ipwho.is/<ip>` and shows:
  - location: city, region, country with its emoji flag, continent, postal code, lat/lon;
  - timezone: IANA id and UTC offset;
  - network: ISP, org, ASN, domain.
- A **My IP** button that fetches `https://ipwho.is/` (no address). It fills the input with your public IP and shows its result.
- Links that open in a new tab, which the app itself never fetches:
  - **Open in ip-api**: `http://ip-api.com/json/<ip>?fields=66846719`, which includes the mobile/proxy/hosting flags;
  - **DNS check**: `http://edns.ip-api.com/json`, which shows your DNS resolver.
- The raw JSON response, shown with `formatJson` and a copy button.

## Non-goals

- Calling ip-api.com from the app. Its free tier is HTTP only, and browsers block HTTP fetches from an HTTPS page (mixed content).
- Proxy/VPN/hosting detection inline. That is only available via the ip-api link.
- Hostnames or domains as input (no DNS resolution). Lookups take IP addresses only.
- Subnet/CIDR calculation, which could be a separate tool later.
- Caching or history of lookups.

## Anti-goals

- Any network request that you didn't trigger with a click. Typing never fetches.
- Sending a private, loopback or otherwise non-public address to the service. **Look up** is disabled for those, with a one-line reason, because the service can't say anything about them.
- Showing a result for an address other than the one in the input. Editing the input clears the previous result.
- Loading remote images (ipwho.is returns a flag image URL). Use the emoji only.
- Persisting or logging the address or the response.

## Approaches considered

- **A. Fetch on click from an HTTPS service, with links out to ip-api (picked).**
  - The result shows inline, and there is only one, explicit network call.
  - It is a deliberate exception to "nothing leaves the browser".
- B. Bundle an offline database (DB-IP Lite).
  - It keeps the offline rule.
  - But it means about 15 MB (country + ASN) to about 100 MB (city) in the precache, the data goes stale, and there is no proxy data.
- C. Offline facts plus ip-api links only.
  - It keeps the rule.
  - But nothing shows inline.

The owner picked A. The owner first asked about ip-api.com itself. It is HTTP only on the free tier, so it can't be called from the HTTPS-served PWA, and it is kept as a link instead.

## Service choice (my call)

The service is **ipwho.is**. I probed it on 2026-12-01 and got:

- HTTPS;
- `Access-Control-Allow-Origin: *`;
- no API key;
- the fields listed above.

The free tier is for non-commercial use, which suits a personal toolbox. ipapi.co was rejected because it returned 429 on its first request. The endpoint is a single constant in the tool folder, so it's easy to swap.

## Behaviour

- **Empty input:** empty output, no error, and **Look up** disabled. **My IP** is still available.
- **Invalid input:** an inline error from `logic.ts`, e.g. `not a valid IPv4 or IPv6 address`. IPv4 with leading zeros (`010.0.0.1`) is rejected because it's ambiguous.
- **Lookup states:**
  - idle;
  - loading: the button shows progress, and a second click is ignored;
  - result;
  - error.
- **Errors map to plain messages:**
  - fetch rejected → "Lookup needs a network connection";
  - HTTP 429 → "Rate limited by ipwho.is, try again later";
  - `success: false` → the service's `message`;
  - unexpected JSON shape → "Unexpected response from ipwho.is".
- An in-flight request whose input has since changed is discarded (AbortController).
- The tool still opens offline. The offline facts work, and only the lookup reports the network error.

## Code shape

- `logic.ts` (pure, never throws, `Result<T>`):
  - `parseIp(text)` → `{ version, canonical, kind }`;
  - `toLookupRows(json)` → display rows, validating the ipwho.is shape.
- `api.ts`:
  - `lookup(ip?: string, signal)` → `Result<IpWhoIs>`;
  - its only side effect is `fetch`.
- `Tool.tsx`: `ToolPage` + `Stack`, `TextInput` (autoFocus, single line), the buttons, and a rows table + `TextOutput` for the raw JSON.
- Tests:
  - `logic.test.ts` covers valid/invalid v4/v6, each kind, IPv4-mapped IPv6, zone ids (`fe80::1%eth0`, rejected) and the response mapping, including missing fields;
  - `Tool.test.tsx` stubs `fetch` and covers the happy path, a private-IP disabled button, and an offline error.
- Category: `web`. Slug: `ip-lookup`. Keywords: ip, geo, geolocation, asn, isp, whois, location.

## Changes outside the tool folder (the rule exception)

- The parent spec and AGENTS.md "Nothing leaves the browser" rule gain one stated exception: `ip-lookup` may fetch `https://ipwho.is` when the user clicks, and nothing else.
- `scripts/check-dist.mjs` allowlist:
  - `https://ipwho.is`, with a comment that this is the one real runtime request, user-triggered;
  - `http://ip-api.com` and `http://edns.ip-api.com`, with a comment that they are link targets only and never fetched.
- The service worker must not cache the API response. Workbox's default precache-only setup already doesn't, so no config change is expected; verify this in the build.

## Left to the builder

- The exact row layout and labels.
- Whether the offline facts also show integer/hex forms of IPv4. Leave them out unless they're trivial.
