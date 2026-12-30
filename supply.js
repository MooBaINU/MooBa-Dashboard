
"use strict";

(() => {

  const SUPPLY_API =
    "https://mooba-supply-api.moobainu.workers.dev/v1/supply";

  const EXPECTED_MOOBA =
    "0x60080c2dd21edb3a8363c17a1c694f55ecf98aa7";

  const EXPECTED_CHAIN_ID = 137;

  const supplyElements = {
    total: document.getElementById("total-supply"),
    circulating: document.getElementById("circulating-supply"),
    burned: document.getElementById("burned-supply"),
    pinklock: document.getElementById("pinklock-supply"),
    status: document.getElementById("supply-status")
  };

  const REFRESH_INTERVAL = 60000;

  function setText(element, value) {
    if (element) {
      element.textContent = value;
    }
  }

  function formatSupply(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return "Unavailable";
    }

    return number.toLocaleString("en-US", {
      maximumFractionDigits: 9
    }) + " MOOBA";
  }

  function displaySupply(element, value) {
    setText(element, formatSupply(value));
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

    const values = [
      total,
      burned,
      circulating,
      remaining,
      pinklock
    ];

    if (
      values.some(value => !Number.isFinite(value) || value < 0) ||
      total <= 0
    ) {
      throw new Error("Supply API returned invalid supply figures.");
    }

    const tolerance = 0.01;

    if (Math.abs(total - burned - remaining) > tolerance) {
      throw new Error("Total supply and burned supply do not reconcile.");
    }

    if (Math.abs(remaining - pinklock - circulating) > tolerance) {
      throw new Error("Circulating supply reconciliation failed.");
    }

    return {
      total,
      burned,
      circulating,
      pinklock,
      remaining
    };
  }

  async function loadSupplyData() {
    setText(
      supplyElements.status,
      "Updating supply data..."
    );

    try {
      const result = await fetchSupply();
      const supply = verifySupplyData(result);

      displaySupply(supplyElements.total, supply.total);
      displaySupply(supplyElements.circulating, supply.circulating);
      displaySupply(supplyElements.burned, supply.burned);
      displaySupply(supplyElements.pinklock, supply.pinklock);

      setText(
        supplyElements.status,
        "Supply data verified · Polygon PoS · Block " +
        result.blockNumber
      );

    } catch (error) {
      console.error("MOOBA supply error:", error);

      setText(
        supplyElements.status,
        "Supply verification unavailable. Please try again later."
      );
    }
  }

  loadSupplyData();

  setInterval(loadSupplyData, REFRESH_INTERVAL);

})();
