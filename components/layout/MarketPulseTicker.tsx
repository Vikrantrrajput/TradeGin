"use client";

import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, RefreshCw } from "lucide-react";

export interface TickerItem {
  symbol: string;
  value: string;
  change: string;
  positive: boolean;
  isLive?: boolean;
}

const DEFAULT_TICKER_ITEMS: TickerItem[] = [
  { symbol: "NIFTY 50", value: "24,850.30", change: "+0.65%", positive: true, isLive: false },
  { symbol: "BANK NIFTY", value: "52,430.15", change: "+0.82%", positive: true, isLive: false },
  { symbol: "FINNIFTY", value: "23,610.80", change: "-0.15%", positive: false, isLive: false },
  { symbol: "INDIA VIX", value: "13.25", change: "-2.40%", positive: false, isLive: false },
  { symbol: "SENSEX", value: "81,224.75", change: "+0.58%", positive: true, isLive: false },
];

export function MarketPulseTicker() {
  const [items, setItems] = useState<TickerItem[]>(DEFAULT_TICKER_ITEMS);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const fetchLiveMarket = async () => {
    try {
      setIsUpdating(true);
      const res = await fetch("/api/market-pulse");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items) && data.items.length > 0) {
          setItems(data.items);
          const feedIsLive = Boolean(data.isLive);
          setIsLive(feedIsLive);
          if (feedIsLive) {
            const time = new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            });
            setLastUpdated(time);
          } else {
            setLastUpdated(null);
          }
        }
      }
    } catch (err) {
      setIsLive(false);
      console.warn("Could not refresh live market pulse:", err);
    } finally {
      setIsUpdating(false);
    }
  };

  useEffect(() => {
    fetchLiveMarket();
    // Refresh every 60 seconds
    const interval = setInterval(fetchLiveMarket, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-slate-950 text-slate-300 py-2.5 px-4 border-b border-slate-800 text-xs overflow-x-auto whitespace-nowrap scrollbar-none select-none">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
        <div className={`flex items-center gap-2 font-semibold tracking-wider shrink-0 ${isLive ? "text-emerald-400" : "text-slate-400"}`}>
          {isLive ? (
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          ) : (
            <span className="inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          )}
          <span>MARKET PULSE</span>
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded font-mono border ${
              isLive
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                : "bg-slate-800 text-amber-300 border-slate-700"
            }`}
          >
            {isLive && lastUpdated ? `LIVE ${lastUpdated}` : "REFERENCE"}
          </span>
        </div>

        <div className="flex items-center gap-6 sm:gap-8 overflow-x-auto scrollbar-none py-0.5">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 shrink-0 transition-colors"
            >
              <span className="font-semibold text-white tracking-wide">
                {item.symbol}
              </span>
              <span className="font-mono text-slate-200">{item.value}</span>
              <span
                className={`inline-flex items-center gap-0.5 font-bold font-mono ${
                  item.positive ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {item.positive ? (
                  <TrendingUp className="w-3 h-3 stroke-[2.5]" />
                ) : (
                  <TrendingDown className="w-3 h-3 stroke-[2.5]" />
                )}
                {item.change}
              </span>
            </div>
          ))}
        </div>

        <button
          onClick={fetchLiveMarket}
          disabled={isUpdating}
          title="Refresh market prices"
          className="hidden md:flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors shrink-0 disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3 h-3 ${isUpdating ? "animate-spin text-emerald-400" : ""}`}
          />
          <span className="sr-only">Refresh</span>
        </button>
      </div>
    </div>
  );
}
