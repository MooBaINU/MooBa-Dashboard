
"use strict";

(() => {
  const SUPPLY_API =
    "https://mooba-supply-api.moobainu.workers.dev/v1/supply";

  const EXPECTED_MOOBA =
    "0x60080c2dd21edb3a8363c17a1c694f55ecf98aa7";

  const EXPECTED_CHAIN_ID = 137;
  const REFRESH_INTERVAL = 60000;

  const supplyElements = {
    total: document.getElementById("total-supply"),
    circulating: document.getElementById("circulating-supply"),
    burned: document.getElementById("burned-supply"),
    pinklock: document.getElementById("pinklock-supply"),
    status: document.getElementById("supply-status")
  };

  let isLoading = false;
  let lastSuccessfulUpdate = null;
  let lastSuccessfulBlock = null;

  function setText(element, value) {
    if (element) element.textContent = value;
  }

  function formatSupply(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) return "Unavailable";

    return number.toLocaleString("en-US", {
      maximumFractionDigits: 9
    }) + " MOOBA";
  }

  function displaySupply(element, value) {
    setText(element, formatSupply(value));
  }

  function formatTimestamp(value) {
    const date = new Date(value);

    if (!Number.isFinite(date.getTime())) {
      throw new Error("Invalid API update timestamp.");
    }

    return date.toLocaleString("en-ZA", {
      dateStyle: "medium",
      timeStyle: "medium",
      timeZone: "Africa/Johannesburg"
    });
  }

  function lastVerifiedMessage() {
    if (!lastSuccessfulUpdate) return "";

    return " Last verified: " + lastSuccessfulUpdate +
      " · Block " + lastSuccessfulBlock + ".";
  }

  async function fetchSupply() {
    const response = await fetch(SUPPLY_API, {
      headers: {
        Accept: "application/json"
      },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("Supply API error: " + response.status);
    }

    return response.json();
  }

  function verifySupplyData(result) {
    if (
      result.project !== "MooBa INU" ||
      result.symbol !== "MOOBA" ||
      result.network !== "Polygon PoS" ||
      Number(result.chainId) !== EXPECTED_CHAIN_ID ||
      String(result.contractAddress).toLowerCase() !== EXPECTED_MOOBA
    ) {
      throw new Error("Supply API identity verification failed.");
    }

    const total = Number(result.totalSupply);
    const burned = Number(result.burnedSupply);
    const circulating = Number(result.circulatingSupply);
    const remaining = Number(result.remainingOutsideDeadWallet);
    const pinklock = Number(result.pinkLock?.actualMoobaBalance);

    const values = [total, burned, circulating, remaining, pinklock];

    if (
      values.some(value => !Number.isFinite(value) || value < 0) ||
      total <= 0
    ) {
      throw new Error("Supply API returned invalid supply figures.");
    }

    if (
      !result.blockNumber ||
      !Number.isFinite(Number(result.blockNumber))
    ) {
      throw new Error("Invalid Polygon block number.");
    }

    const tolerance = 0.01;

    if (Math.abs(total - burned - remaining) > tolerance) {
      throw new Error("Total supply and burned supply do not reconcile.");
    }

    if (Math.abs(remaining - pinklock - circulating) > tolerance) {
      throw new Error("Circulating supply reconciliation failed.");
    }

    const updated = formatTimestamp(result.lastUpdated);

    return {
      total,
      burned,
      circulating,
      pinklock,
      block: result.blockNumber,
      updated
    };
  }

  async function loadSupplyData() {
    if (isLoading) return;

    isLoading = true;

    setText(
      supplyElements.status,
      "Refreshing supply data..." + lastVerifiedMessage()
    );

    try {
      const result = await fetchSupply();
      const supply = verifySupplyData(result);

      displaySupply(supplyElements.total, supply.total);
      displaySupply(supplyElements.circulating, supply.circulating);
      displaySupply(supplyElements.burned, supply.burned);
      displaySupply(supplyElements.pinklock, supply.pinklock);

      lastSuccessfulUpdate = supply.updated;
      lastSuccessfulBlock = supply.block;

      setText(
        supplyElements.status,
        "Supply data verified · Polygon PoS · Block " +
        supply.block + " · Updated " + supply.updated
      );

    } catch (error) {
      console.error("MOOBA supply error:", error);

      setText(
        supplyElements.status,
        "API connection or verification error. Displaying last verified figures." +
        lastVerifiedMessage()
      );

    } finally {
      isLoading = false;
    }
  }

  loadSupplyData();
  setInterval(loadSupplyData, REFRESH_INTERVAL);
})();
