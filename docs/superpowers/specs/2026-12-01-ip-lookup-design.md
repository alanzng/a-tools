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

## Addendum: verified crawler detection (2026-12-01)

### Intent

The owner wants to know whether an IP is a bot, such as Googlebot or an AI crawler, and to have it stand out clearly. The ipwho.is org ("Google LLC") can't answer that, because Google Cloud customers share the same networks. The reliable offline method is to match the address against the IP lists the crawler operators publish.

### Approaches considered

- **A. Bundle the published lists, with a refresh script (picked).** The address is checked offline as you type. There's no new network exception. The lists go stale between refreshes, so the date they were last updated is shown.
- B. Guess from the ipwho.is org or ISP. This is wrong for cloud customers.
- C. Fetch the lists live when you click. That adds more network exceptions, which goes against keeping a single one.

The owner picked A, covering search engines and AI crawlers.

### Sources

All of these were probed on 2026-12-01. They share one format, `{ creationTime, prefixes: [{ ipv4Prefix } | { ipv6Prefix }] }`.

| Operator | Bot label | URL |
|---|---|---|
| Google | Googlebot | `https://developers.google.com/static/search/apis/ipranges/googlebot.json` |
| Google | Google special crawler | `…/special-crawlers.json` |
| Google | Google user-triggered fetcher | `…/user-triggered-fetchers.json`, `…/user-triggered-fetchers-google.json` |
| Microsoft | Bingbot | `https://www.bing.com/toolbox/bingbot.json` |
| Apple | Applebot | `https://search.developer.apple.com/applebot.json` |
| DuckDuckGo | DuckDuckBot / DuckAssistBot | `https://duckduckgo.com/duckduckbot.json`, `https://duckduckgo.com/duckassistbot.json` (currently identical; merge duplicates) |
| OpenAI | GPTBot | `https://openai.com/gptbot.json` |
| OpenAI | ChatGPT-User | `https://openai.com/chatgpt-user.json` |
| OpenAI | OAI-SearchBot | `https://openai.com/searchbot.json` |
| Perplexity | PerplexityBot | `https://www.perplexity.com/perplexitybot.json` |
| Perplexity | Perplexity-User | `https://www.perplexity.com/perplexity-user.json` |
| Common Crawl | CCBot | `https://index.commoncrawl.org/ccbot.json` |

Anthropic's ClaudeBot has no published list (404), so it can't be verified and is left out. Any bot without a list is out of scope.

There are about 3,200 prefixes in total.

### Behaviour

- **Offline, as you type,** a valid address is matched against the bundled ranges. An IPv4-mapped address is matched by its inner IPv4.
- **On a match,** a highlighted badge appears next to the facts line, e.g. **✓ Verified crawler: Googlebot (Google)**. It uses the accent token (`bg-primary` / `text-primary-foreground`), not a new colour.
  - If the ranges of several lists contain the address, the most specific prefix wins. On a tie, the list order in the table above decides.
- **With no match,** a muted line says `Not in known crawler lists (updated <date>)`. The tool never says "not a bot", because an unlisted address proves nothing.
- `<date>` is the newest `creationTime` across the bundled lists, shown as `YYYY-MM-DD`. A badge's tooltip also shows its own list's date.
- **For non-public kinds** (private, loopback …), no crawler line is shown.

### Code shape

- **`src/tools/ip-lookup/crawler-ranges.json`:** generated data, committed. The data file is named so that `./bots` resolves to `bots.ts`. It holds `{ updated, lists: [{ operator, bot, updated, v4: string[], v6: string[] }] }` and no source URLs. That keeps `check-dist` clean and keeps unfetched strings out of the bundle.
  - It's imported only by `bots.ts`, so it stays in the tool's lazy chunk. `check-dist` already asserts tool code stays out of the entry chunk.
- **`src/tools/ip-lookup/bots.ts`:**
  - `matchCrawler(ip: ParsedIp, data = BOTS): { operator: string; bot: string; updated: string } | null`;
  - it is pure and parses prefixes once, lazily. IPv4 is a 32-bit numeric compare, and IPv6 is a `bigint` compare.
- **`scripts/update-bot-ranges.mjs`** and `npm run update-bot-ranges`:
  - it is the only place the URLs live;
  - it is run by hand, never at build or in CI;
  - it fetches each URL, validates each prefix (it rejects a malformed CIDR and never writes a partial file), merges duplicate lists and sorts deterministically;
  - it writes `crawler-ranges.json` and prints per-list counts.
- **Tests:**
  - `bots.test.ts` uses a small inline fixture to cover v4 and v6 matches, the edges of a prefix, most-specific-wins, a mapped address and no match;
  - one smoke test runs against the real `crawler-ranges.json`, using an address taken from its first Googlebot prefix;
  - a `Tool.test.tsx` test checks that the badge shows and that the no-match line shows.

### Non-goals

- Reverse-DNS verification.
- Detecting bots that publish no list.
- User-agent analysis.
- Automatic or scheduled refresh.
