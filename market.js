
"use strict";

(() => {

  const MARKET_API =
    "https://api.geckoterminal.com/api/v2/networks/polygon_pos/pools/0x62c6a7a84339c44dd63919fe324dd1d53d4f7e69";

  const SUPPLY_API =
    "https://mooba-supply-api.moobainu.workers.dev/v1/supply";

  const EXCHANGE_API =
    "https://open.er-api.com/v6/latest/USD";

  const REFRESH_INTERVAL = 60000;

  const EXPECTED_POOL =
    "0x62c6a7a84339c44dd63919fe324dd1d53d4f7e69";

  const EXPECTED_MOOBA =
    "0x60080c2dd21edb3a8363c17a1c694f55ecf98aa7";

  const EXPECTED_USDC =
    "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359";

  const EXPECTED_CHAIN_ID = 137;

  const elements = {
    priceUSD: document.getElementById("price-usd"),
    priceZAR: document.getElementById("price-zar"),
    change: document.getElementById("price-change"),

    buyCount: document.getElementById("buy-count"),
    sellCount: document.getElementById("sell-count"),

    fdvOriginal: document.getElementById("fdv-original"),
    fdvOriginalZAR: document.getElementById("fdv-original-zar"),

    fdvPostBurn: document.getElementById("fdv-post-burn"),
    fdvPostBurnZAR: document.getElementById("fdv-post-burn-zar"),

    volume: document.getElementById("volume"),
    liquidity: document.getElementById("liquidity"),

    txM5: document.getElementById("tx-m5"),
    txH1: document.getElementById("tx-h1"),
    txH24: document.getElementById("tx-h24"),

    updated: document.getElementById("market-updated"),
    status: document.getElementById("market-status")
  };

  let zarRate = null;

  function setText(element, value) {
    if (element) {
      element.textContent = value;
    }
  }

  function formatUSD(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return "--";
    }

    return number.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatZAR(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return "--";
    }

    return "R" + number.toLocaleString("en-ZA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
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

  function convertUSDToZAR(value) {
    if (zarRate === null || !Number.isFinite(Number(value))) {
      return null;
    }

    return Number(value) * zarRate;
  }

  function displayUSDAndZAR(usdElement, zarElement, value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      setText(usdElement, "--");
      setText(zarElement, "ZAR: --");
      return;
    }

    const zar = convertUSDToZAR(number);

    setText(usdElement, formatUSD(number));

    setText(
      zarElement,
      zar === null ? "ZAR: --" : "ZAR: " + formatZAR(zar)
    );
  }

  function formatTransactions(period) {
    if (!period) {
      return "--";
    }

    const buys = Number(period.buys);
    const sells = Number(period.sells);

    if (!Number.isFinite(buys) || !Number.isFinite(sells)) {
      return "--";
    }

    return (buys + sells).toLocaleString("en-US");
  }

  function formatTradeCount(value) {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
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

  async function loadExchangeRate() {
    try {
      const result = await fetchJSON(EXCHANGE_API);
      const rate = Number(result?.rates?.ZAR);

      if (
        result.result !== "success" ||
        !Number.isFinite(rate) ||
        rate <= 0
      ) {
        throw new Error("Invalid USD/ZAR exchange rate.");
      }

      zarRate = rate;

    } catch (error) {
      console.warn("USD/ZAR exchange rate unavailable:", error);
    }
  }

  async function loadSupplyData() {
    const result = await fetchJSON(SUPPLY_API);

    if (
      result.project !== "MooBa INU" ||
      result.symbol !== "MOOBA" ||
      result.network !== "Polygon PoS" ||
      Number(result.chainId) !== EXPECTED_CHAIN_ID ||
      String(result.contractAddress).toLowerCase() !== EXPECTED_MOOBA
    ) {
      throw new Error("Supply API token identity verification failed.");
    }

    const total = Number(result.totalSupply);
    const burned = Number(result.burnedSupply);
    const circulating = Number(result.circulatingSupply);
    const remaining = Number(result.remainingOutsideDeadWallet);

    if (
      !Number.isFinite(total) ||
      !Number.isFinite(burned) ||
      !Number.isFinite(circulating) ||
      !Number.isFinite(remaining) ||
      total <= 0 ||
      burned < 0 ||
      circulating < 0 ||
      remaining < 0
    ) {
      throw new Error("Supply API returned invalid supply figures.");
    }

    const tolerance = 0.01;

    if (Math.abs(total - burned - remaining) > tolerance) {
      throw new Error("Supply accounting reconciliation failed.");
    }

    return {
      total,
      burned,
      circulating,
      remaining
    };
  }

  function verifyPoolIdentity(result) {
    const poolId = String(result?.data?.id || "").toLowerCase();

    const baseToken = String(
      result?.data?.relationships?.base_token?.data?.id || ""
    ).toLowerCase();

    const quoteToken = String(
      result?.data?.relationships?.quote_token?.data?.id || ""
    ).toLowerCase();

    if (poolId !== "polygon_pos_" + EXPECTED_POOL) {
      throw new Error("Unexpected GeckoTerminal pool.");
    }

    if (baseToken !== "polygon_pos_" + EXPECTED_MOOBA) {
      throw new Error("Pool base token is not the official MOOBA contract.");
    }

    if (quoteToken !== "polygon_pos_" + EXPECTED_USDC) {
      throw new Error("Pool quote token is not the expected USDC contract.");
    }
  }

  async function loadMarketData() {
    setText(elements.status, "Updating market data...");

    try {
      const [marketResult, supply] = await Promise.all([
        fetchJSON(MARKET_API),
        loadSupplyData()
      ]);

      verifyPoolIdentity(marketResult);

      const pool = marketResult.data.attributes;

      const price = Number(pool.base_token_price_usd);
      const change = Number(pool.price_change_percentage?.h24);
      const volume = Number(pool.volume_usd?.h24);
      const liquidity = Number(pool.reserve_in_usd);

      if (!Number.isFinite(price) || price <= 0) {
        throw new Error("Invalid MOOBA price returned.");
      }

      if (!Number.isFinite(volume) || volume < 0) {
        throw new Error("Invalid trading volume returned.");
      }

      if (!Number.isFinite(liquidity) || liquidity < 0) {
        throw new Error("Invalid pool liquidity returned.");
      }

      const transactions24h = pool.transactions?.h24;

      setText(
        elements.buyCount,
        formatTradeCount(transactions24h?.buys)
      );

      setText(
        elements.sellCount,
        formatTradeCount(transactions24h?.sells)
      );

      setText(elements.priceUSD, formatTokenPrice(price, "USD"));

      const priceZAR = convertUSDToZAR(price);

      setText(
        elements.priceZAR,
        priceZAR === null
          ? "ZAR: Conversion unavailable"
          : "ZAR: " + formatTokenPrice(priceZAR, "ZAR")
      );

      setText(
        elements.change,
        "24-hour change: " +
        (
          Number.isFinite(change)
            ? (change > 0 ? "+" : "") + change.toFixed(2) + "%"
            : "--"
        )
      );

      const originalFDV = supply.total * price;

      displayUSDAndZAR(
        elements.fdvOriginal,
        elements.fdvOriginalZAR,
        originalFDV
      );

      const postBurnFDV = supply.remaining * price;

      displayUSDAndZAR(
        elements.fdvPostBurn,
        elements.fdvPostBurnZAR,
        postBurnFDV
      );

      setText(elements.volume, formatUSD(volume));
      setText(elements.liquidity, formatUSD(liquidity));

      setText(
        elements.txM5,
        formatTransactions(pool.transactions?.m5)
      );

      setText(
        elements.txH1,
        formatTransactions(pool.transactions?.h1)
      );

      setText(
        elements.txH24,
        formatTransactions(transactions24h)
      );

      setText(elements.updated, new Date().toLocaleString());

      if (liquidity < 500) {
        setText(
          elements.status,
          "Warning: Very low reported pool liquidity. Trading may cause significant price impact."
        );
      } else {
        setText(
          elements.status,
          "Market data connected · QuickSwap MOOBA / USDC"
        );
      }

    } catch (error) {
      console.error("MOOBA market error:", error);

      setText(
        elements.status,
        "Market data or supply verification unavailable. Please try again shortly."
      );
    }
  }

  async function updateMarket() {
    await loadExchangeRate();
    await loadMarketData();
  }

  updateMarket();

  setInterval(updateMarket, REFRESH_INTERVAL);

})();
