
"use strict";

const MARKET_API =
  "https://api.geckoterminal.com/api/v2/networks/polygon_pos/pools/0x62c6a7a84339c44dd63919fe324dd1d53d4f7e69";

const USDZAR_API =
  "https://open.er-api.com/v6/latest/USD";

const REFRESH_INTERVAL = 60000;

const elements = {
  priceUSD: document.getElementById("price-usd"),
  priceZAR: document.getElementById("price-zar"),
  change: document.getElementById("price-change"),
  marketCap: document.getElementById("market-cap"),
  fdv: document.getElementById("fdv"),
  volume: document.getElementById("volume"),
  liquidity: document.getElementById("liquidity"),
  txM5: document.getElementById("tx-m5"),
  txH1: document.getElementById("tx-h1"),
  txH24: document.getElementById("tx-h24"),
  updated: document.getElementById("market-updated"),
  status: document.getElementById("market-status")
};

let usdToZar = null;

function formatUSD(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) return "--";

  return number.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4
  });
}

function formatPrice(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) return "--";

  return "$" + number.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
}

function formatTokens(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) return "--";

  return number.toLocaleString("en-US");
}

function setText(element, value) {
  if (element) element.textContent = value;
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("API request failed: " + response.status);
  }

  return response.json();
}

async function loadExchangeRate() {
  try {
    const result = await fetchJSON(USDZAR_API);
    const rate = Number(result.rates?.ZAR);

    if (Number.isFinite(rate) && rate > 0) {
      usdToZar = rate;
    }
  } catch (error) {
    console.warn("Exchange rate unavailable:", error);
  }
}

function getTransactions(period) {
  const data = period || {};

  return (
    Number(data.buys || 0) +
    Number(data.sells || 0)
  );
}

async function loadMarketData() {
  setText(elements.status, "Updating market data...");

  try {
    const result = await fetchJSON(MARKET_API);
    const pool = result?.data?.attributes;

    if (!pool) {
      throw new Error("Market data is missing.");
    }

    const price = Number(pool.base_token_price_usd);
    const change = Number(pool.price_change_percentage?.h24 || 0);
    const fdv = Number(pool.fdv_usd);
    const volume = Number(pool.volume_usd?.h24);
    const liquidity = Number(pool.reserve_in_usd);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error("Invalid MOOBA price returned.");
    }

    setText(elements.priceUSD, formatPrice(price));

    if (usdToZar !== null) {
      setText(
        elements.priceZAR,
        "R" + (price * usdToZar).toFixed(10) + " ZAR"
      );
    } else {
      setText(elements.priceZAR, "ZAR conversion unavailable");
    }

    setText(
      elements.change,
      "24-hour change: " +
      (change > 0 ? "+" : "") +
      change.toFixed(2) + "%"
    );

    setText(elements.fdv, formatUSD(fdv));
    setText(elements.volume, formatUSD(volume));
    setText(elements.liquidity, formatUSD(liquidity));

    // Market cap requires verified circulating supply.
    setText(elements.marketCap, "Awaiting verified supply");

    setText(
      elements.txM5,
      formatTokens(getTransactions(pool.transactions?.m5))
    );

    setText(
      elements.txH1,
      formatTokens(getTransactions(pool.transactions?.h1))
    );

    setText(
      elements.txH24,
      formatTokens(getTransactions(pool.transactions?.h24))
    );

    setText(
      elements.updated,
      new Date().toLocaleString()
    );

    setText(
      elements.status,
      "Market data connected · " + (pool.name || "QuickSwap")
    );

    if (liquidity < 500) {
      setText(
        elements.status,
        "Warning: Very low reported pool liquidity. Trading may cause significant price impact."
      );
    }

  } catch (error) {
    console.error("MOOBA market error:", error);

    setText(
      elements.status,
      "Market data unavailable. Please try again shortly."
    );
  }
}

async function updateMarket() {
  await loadExchangeRate();
  await loadMarketData();
}

updateMarket();
setInterval(updateMarket, REFRESH_INTERVAL);
