import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface MarketItem {
  symbol: string;
  value: string;
  change: string;
  positive: boolean;
  isLive: boolean;
  rawPrice?: number;
  rawChange?: number;
}

const INDICES = [
  {
    symbol: "NIFTY 50",
    query: "^NSEI",
    fallbackValue: "24,850.30",
    fallbackChange: "+0.65%",
    fallbackPositive: true,
  },
  {
    symbol: "BANK NIFTY",
    query: "^NSEBANK",
    fallbackValue: "52,430.15",
    fallbackChange: "+0.82%",
    fallbackPositive: true,
  },
  {
    symbol: "FINNIFTY",
    query: "NIFTY_FIN_SERVICE.NS",
    fallbackValue: "23,610.80",
    fallbackChange: "-0.15%",
    fallbackPositive: false,
  },
  {
    symbol: "INDIA VIX",
    query: "^INDIAVIX",
    fallbackValue: "13.25",
    fallbackChange: "-2.40%",
    fallbackPositive: false,
  },
  {
    symbol: "SENSEX",
    query: "^BSESN",
    fallbackValue: "81,224.75",
    fallbackChange: "+0.58%",
    fallbackPositive: true,
  },
];

const indianFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

async function fetchQuote(item: (typeof INDICES)[number]): Promise<MarketItem> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(item.query)}?interval=1d&range=1d`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
      next: { revalidate: 60 },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      throw new Error(`Status ${res.status}`);
    }

    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;

    if (!meta || typeof meta.regularMarketPrice !== "number") {
      throw new Error("Invalid meta response");
    }

    const price = meta.regularMarketPrice;
    const prev = meta.chartPreviousClose || meta.previousClose || price;
    const changeAmount = price - prev;
    const changePct = prev !== 0 ? (changeAmount / prev) * 100 : 0;
    const isPositive = changeAmount >= 0;

    return {
      symbol: item.symbol,
      value: indianFormatter.format(price),
      change: `${isPositive ? "+" : ""}${changePct.toFixed(2)}%`,
      positive: isPositive,
      isLive: true,
      rawPrice: price,
      rawChange: changeAmount,
    };
  } catch {
    return {
      symbol: item.symbol,
      value: item.fallbackValue,
      change: item.fallbackChange,
      positive: item.fallbackPositive,
      isLive: false,
    };
  }
}

export async function GET() {
  const results = await Promise.all(INDICES.map((item) => fetchQuote(item)));
  const isLive = results.every((r) => r.isLive);

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      isLive,
      items: results,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    }
  );
}
