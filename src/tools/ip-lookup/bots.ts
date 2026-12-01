import { addressValue, type ParsedIp } from "./logic";
import botsJson from "./crawler-ranges.json";

export type BotsData = {
  updated: string;
  lists: {
    operator: string;
    bot: string;
    updated: string;
    v4: string[];
    v6: string[];
  }[];
};

export interface CrawlerMatch {
  operator: string;
  bot: string;
  updated: string;
}

export const BOTS: BotsData = botsJson as BotsData;

interface Range {
  version: 4 | 6;
  /** Masked base address. */
  base: bigint;
  /** Host-bit mask: addresses inside the range satisfy (v | host) === base | host. */
  host: bigint;
  prefix: number;
  index: number;
}

const cache = new WeakMap<BotsData, Range[]>();

function parseRange(text: string, version: 4 | 6, index: number): Range | null {
  const slash = text.indexOf("/");
  if (slash < 0) return null;
  const lenText = text.slice(slash + 1);
  if (!/^\d{1,3}$/.test(lenText)) return null;
  const prefix = Number(lenText);
  const bits = version === 4 ? 32 : 128;
  if (prefix > bits) return null;
  const addr = addressValue(text.slice(0, slash));
  if (!addr || addr.version !== version) return null;
  const host = (1n << BigInt(bits - prefix)) - 1n;
  return { version, base: addr.value & ~host, host, prefix, index };
}

function rangesFor(data: BotsData): Range[] {
  const cached = cache.get(data);
  if (cached) return cached;
  const ranges: Range[] = [];
  {
    data.lists.forEach((l, index) => {
      for (const t of l.v4) {
        const r = parseRange(t, 4, index);
        if (r) ranges.push(r);
      }
      for (const t of l.v6) {
        const r = parseRange(t, 6, index);
        if (r) ranges.push(r);
      }
    });
    cache.set(data, ranges);
  }
  return ranges;
}

/** Finds the most specific published crawler range containing the address. */
export function matchCrawler(
  ip: ParsedIp,
  data: BotsData = BOTS,
): CrawlerMatch | null {
  const addr = addressValue(ip.lookupAddress);
  if (!addr) return null;
  let best: Range | null = null;
  for (const r of rangesFor(data)) {
    if (r.version !== addr.version) continue;
    if ((addr.value & ~r.host) !== r.base) continue;
    if (
      !best ||
      r.prefix > best.prefix ||
      (r.prefix === best.prefix && r.index < best.index)
    ) {
      best = r;
    }
  }
  if (!best) return null;
  const l = data.lists[best.index];
  if (!l) return null;
  return { operator: l.operator, bot: l.bot, updated: l.updated };
}
