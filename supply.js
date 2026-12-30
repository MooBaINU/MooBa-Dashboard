
"use strict";

const SUPPLY_API =
  "https://mooba-supply-api.moobainu.workers.dev/v1/supply";

const supplyElements = {
  total: document.getElementById("total-supply"),
  circulating: document.getElementById("circulating-supply"),
  burned: document.getElementById("burned-supply"),
  pinklock: document.getElementById("pinklock-supply"),
  status: document.getElementById("supply-status"),
  marketCap: document.getElementById("market-cap")
};

function formatSupply(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) return "Unavailable";

  return number.toLocaleString("en-US", {
    maximumFractionDigits: 2
  }) + " MOOBA";
}

function displaySupply(element, value) {
  if (element) {
    element.textContent = formatSupply(value);
  }
}

async function fetchSupply() {
  const response = await fetch(SUPPLY_API, {
    headers: { Accept: "application/json" },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("Supply API error: " + response.status);
  }

  return response.json();
}

async function loadSupplyData() {
  if (supplyElements.status) {
    supplyElements.status.textContent = "Updating supply data...";
  }

  try {
    const result = await fetchSupply();

    const total = Number(result.totalSupply);
    const circulating = Number(result.circulatingSupply);
    const burned = Number(result.burnedSupply);
    const pinklock = Number(
      result.pinkLock?.actualMoobaBalance
    );

    if (
      !Number.isFinite(total) ||
      !Number.isFinite(circulating) ||
      !Number.isFinite(burned) ||
      !Number.isFinite(pinklock)
    ) {
      throw new Error("Supply response contains missing or invalid values.");
    }

    displaySupply(supplyElements.total, total);
    displaySupply(supplyElements.circulating, circulating);
    displaySupply(supplyElements.burned, burned);
    displaySupply(supplyElements.pinklock, pinklock);

    // Calculate market cap only when a valid live price is available.
    const priceResponse = await fetch(
      "https://api.geckoterminal.com/api/v2/networks/polygon_pos/pools/0x62c6a7a84339c44dd63919fe324dd1d53d4f7e69",
      { headers: { Accept: "application/json" } }
    );

    if (priceResponse.ok) {
      const priceData = await priceResponse.json();
      const price = Number(
        priceData?.data?.attributes?.base_token_price_usd
      );

      if (Number.isFinite(price) && price > 0) {
        const marketCap = circulating * price;

        if (supplyElements.marketCap) {
          supplyElements.marketCap.textContent =
            marketCap.toLocaleString("en-US", {
              style: "currency",
              currency: "USD",
              maximumFractionDigits: 2
            });
        }
      }
    }

    if (supplyElements.status) {
      supplyElements.status.textContent =
        "Supply data connected successfully.";
    }

  } catch (error) {
    console.error("MOOBA supply error:", error);

    if (supplyElements.status) {
      supplyElements.status.textContent =
        "Supply data unavailable. Please try again later.";
    }
  }
}

loadSupplyData();
setInterval(loadSupplyData, 60000);
