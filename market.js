
"use strict";

const MARKET_API =
  "https://api.geckoterminal.com/api/v2/networks/polygon_pos/pools/0x62c6a7a84339c44dd63919fe324dd1d53d4f7e69";

const EXCHANGE_API =
  "https://open.er-api.com/v6/latest/USD";

const REFRESH_INTERVAL = 60000;

const elements = {
  priceUSD: document.getElementById("price-usd"),
  priceZAR: document.getElementById("price-zar"),
  priceGBP: document.getElementById("price-gbp"),
  priceJPY: document.getElementById("price-jpy"),
  change: document.getElementById("price-change"),
  marketCap: document.getElementById("market-cap"),
  fdv: document.getElementById("fdv"),
  fdvZAR: document.getElementById("fdv-zar"),
  volume: document.getElementById("volume"),
  liquidity: document.getElementById("liquidity"),
  txM5: document.getElementById("tx-m5"),
  txH1: document.getElementById("tx-h1"),
  txH24: document.getElementById("tx-h24"),
  updated: document.getElementById("market-updated"),
  status: document.getElementById("market-status")
};

let exchangeRates = {
  ZAR: null,
  GBP: null,
  JPY: null
};

function setText(element, value) {
  if (element) {
    element.textContent = value;
  }
}

function formatCurrency(value, currency, maximumFractionDigits = 2) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "--";
  }

  return number.toLocaleString("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits
  });
}

// South African Rand display using R instead of ZAR.
function formatZAR(value, maximumFractionDigits = 2) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "--";
  }

  return "R" + number.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits
  });
}

function formatTokenPrice(value, currency) {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return "--";
  }

  return number.toLocaleString("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 12
  });
}

function formatTokens(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "--";
  }

  return number.toLocaleString("en-US");
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json"
    },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("API request failed: " + response.status);
  }

  return response.json();
}

async function loadExchangeRates() {
  try {
    const result = await fetchJSON(EXCHANGE_API);

    if (result.result !== "success" || !result.rates) {
      throw new Error("Exchange-rate response is invalid.");
    }

    const zar = Number(result.rates.ZAR);
    const gbp = Number(result.rates.GBP);
    const jpy = Number(result.rates.JPY);

    if (zar > 0 && Number.isFinite(zar)) {
      exchangeRates.ZAR = zar;
    }

    if (gbp > 0 && Number.isFinite(gbp)) {
      exchangeRates.GBP = gbp;
    }

    if (jpy > 0 && Number.isFinite(jpy)) {
      exchangeRates.JPY = jpy;
    }

  } catch (error) {
    console.warn("Exchange rates unavailable:", error);
  }
}

function convertUSD(value, currency) {
  const rate = exchangeRates[currency];

  if (rate === null || !Number.isFinite(rate)) {
    return null;
  }

  return Number(value) * rate;
}

function getTransactions(period) {
  const data = period || {};

  return (
    Number(data.buys || 0) +
    Number(data.sells || 0)
  );
}

function displayPriceConversions(price) {
  const zar = convertUSD(price, "ZAR");
  const gbp = convertUSD(price, "GBP");
  const jpy = convertUSD(price, "JPY");

  setText(
    elements.priceZAR,
    zar === null
      ? "ZAR: Conversion unavailable"
      : "ZAR: " + formatZAR(zar, 12)
  );

  setText(
    elements.priceGBP,
    gbp === null
      ? "GBP: Conversion unavailable"
      : "GBP: " + formatTokenPrice(gbp, "GBP")
  );

  setText(
    elements.priceJPY,
    jpy === null
      ? "JPY: Conversion unavailable"
      : "JPY: " + formatTokenPrice(jpy, "JPY")
  );
}

function displayFDVConversions(fdv) {
  const zar = convertUSD(fdv, "ZAR");

  setText(elements.fdv, formatCurrency(fdv, "USD"));

  setText(
    elements.fdvZAR,
    zar === null
      ? "ZAR: Conversion unavailable"
      : "ZAR: " + formatZAR(zar)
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

    setText(
      elements.priceUSD,
      formatTokenPrice(price, "USD")
    );

    displayPriceConversions(price);

    setText(
      elements.change,
      "24-hour change: " +
      (change > 0 ? "+" : "") +
      change.toFixed(2) + "%"
    );

    if (Number.isFinite(fdv)) {
      displayFDVConversions(fdv);
    } else {
      setText(elements.fdv, "Unavailable");
      setText(elements.fdvZAR, "ZAR: Unavailable");
    }

    setText(elements.volume, formatCurrency(volume, "USD"));
    setText(elements.liquidity, formatCurrency(liquidity, "USD"));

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

    if (Number.isFinite(liquidity) && liquidity < 500) {
      setText(
        elements.status,
        "Warning: Very low reported pool liquidity. Trading may cause significant price impact."
      );
    } else {
      setText(
        elements.status,
        "Market data connected · " + (pool.name || "QuickSwap")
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
  await loadExchangeRates();
  await loadMarketData();
}

updateMarket();

setInterval(updateMarket, REFRESH_INTERVAL);
