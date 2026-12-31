
"use strict";

(() => {
  const POOL_ADDRESS =
    "0x62c6a7a84339c44dd63919fe324dd1d53d4f7e69";

  const API_BASE =
    "https://api.geckoterminal.com/api/v2/networks/polygon_pos/pools/";

  const chartElement = document.getElementById("price-chart");
  const statusElement = document.getElementById("chart-status");
  const buttons = document.querySelectorAll(".chart-timeframe");

  if (!chartElement || !statusElement) return;

  if (!window.LightweightCharts) {
    statusElement.textContent = "Chart library unavailable";
    return;
  }

  const {
    createChart,
    CandlestickSeries,
    HistogramSeries
  } = window.LightweightCharts;

  let chart = null;
  let candleSeries = null;
  let volumeSeries = null;
  let activeRange = "24H";
  let resizeObserver = null;
  let requestNumber = 0;

  const ranges = {
    "24H": {
      timeframe: "minute",
      aggregate: 15,
      limit: 96,
      label: "24-hour history"
    },
    "7D": {
      timeframe: "hour",
      aggregate: 1,
      limit: 168,
      label: "7-day history"
    },
    "30D": {
      timeframe: "hour",
      aggregate: 1,
      limit: 720,
      label: "30-day history"
    },
    "90D": {
      timeframe: "hour",
      aggregate: 4,
      limit: 540,
      label: "90-day history"
    }
  };

  function setStatus(message) {
    statusElement.textContent = message;
  }

  function clearChart() {
    if (candleSeries) candleSeries.setData([]);
    if (volumeSeries) volumeSeries.setData([]);
  }

  function createChartInstance() {
    if (chart) return;

    chart = createChart(chartElement, {
      width: chartElement.clientWidth || 600,
      height: 420,

      layout: {
        background: {
          color: "#10091b"
        },
        textColor: "#aa9bb9",
        attributionLogo: true
      },

      grid: {
        vertLines: {
          color: "#28183b"
        },
        horzLines: {
          color: "#28183b"
        }
      },

      rightPriceScale: {
        borderColor: "#39254d"
      },

      timeScale: {
        borderColor: "#39254d",
        timeVisible: true,
        secondsVisible: false
      },

      crosshair: {
        mode: 0
      },

      handleScroll: true,
      handleScale: true
    });

    candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#48d597",
      downColor: "#e879c5",
      borderUpColor: "#48d597",
      borderDownColor: "#e879c5",
      wickUpColor: "#48d597",
      wickDownColor: "#e879c5",

      priceFormat: {
        type: "price",
        precision: 10,
        minMove: 0.0000000001
      },

      priceLineVisible: true,
      lastValueVisible: true
    });

    chart.addPane();

    volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: {
        type: "volume"
      },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });

    volumeSeries.moveToPane(1);
    chart.panes()[1].setHeight(90);

    resizeObserver = new ResizeObserver(entries => {
      if (!chart) return;

      const width = entries[0].contentRect.width;

      if (width > 0) {
        chart.applyOptions({ width });
      }
    });

    resizeObserver.observe(chartElement);
  }

  function parseCandles(rows) {
    if (!Array.isArray(rows)) {
      throw new Error("Invalid historical data response.");
    }

    const candles = [];
    const volumes = [];

    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 6) continue;

      const timestamp = Number(row[0]);
      const open = Number(row[1]);
      const high = Number(row[2]);
      const low = Number(row[3]);
      const close = Number(row[4]);
      const volume = Number(row[5]);

      if (
        !Number.isFinite(timestamp) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        !Number.isFinite(volume) ||
        open <= 0 ||
        high <= 0 ||
        low <= 0 ||
        close <= 0 ||
        volume < 0 ||
        high < low ||
        high < open ||
        high < close ||
        low > open ||
        low > close
      ) {
        continue;
      }

      candles.push({
        time: timestamp,
        open,
        high,
        low,
        close
      });

      volumes.push({
        time: timestamp,
        value: volume,
        color: close >= open
          ? "rgba(72, 213, 151, 0.45)"
          : "rgba(232, 121, 197, 0.45)"
      });
    }

    candles.sort((a, b) => a.time - b.time);
    volumes.sort((a, b) => a.time - b.time);

    const uniqueCandles = [];
    const uniqueVolumes = [];

    for (let i = 0; i < candles.length; i++) {
      if (
        uniqueCandles.length &&
        uniqueCandles[uniqueCandles.length - 1].time === candles[i].time
      ) {
        uniqueCandles[uniqueCandles.length - 1] = candles[i];
        uniqueVolumes[uniqueVolumes.length - 1] = volumes[i];
      } else {
        uniqueCandles.push(candles[i]);
        uniqueVolumes.push(volumes[i]);
      }
    }

    if (!uniqueCandles.length) {
      throw new Error("No historical trading candles are available.");
    }

    return {
      candles: uniqueCandles,
      volumes: uniqueVolumes
    };
  }

  async function fetchHistory(range) {
    const settings = ranges[range];

    if (!settings) {
      throw new Error("This timeframe is not supported.");
    }

    const query = new URLSearchParams({
      aggregate: String(settings.aggregate),
      limit: String(settings.limit),
      currency: "usd",
      token: "base",
      include_empty_intervals: "false"
    });

    const url =
      API_BASE +
      POOL_ADDRESS +
      "/ohlcv/" +
      settings.timeframe +
      "?" +
      query.toString();

    const response = await fetch(url, {
      headers: {
        Accept: "application/json"
      },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        "Historical data provider returned HTTP " + response.status
      );
    }

    const result = await response.json();
    const rows = result?.data?.attributes?.ohlcv_list;

    if (!Array.isArray(rows)) {
      throw new Error("Historical data format was not recognised.");
    }

    return parseCandles(rows);
  }

  async function loadRange(range) {
    const thisRequest = ++requestNumber;

    activeRange = range;

    buttons.forEach(button => {
      const selected = button.dataset.range === range;

      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    if (range === "1Y") {
      clearChart();
      setStatus(
        "1Y unavailable · Public API historical data is limited to 6 months."
      );
      return;
    }

    setStatus("Loading " + range + " historical data...");

    try {
      const data = await fetchHistory(range);

      if (thisRequest !== requestNumber) return;

      createChartInstance();

      candleSeries.setData(data.candles);
      volumeSeries.setData(data.volumes);

      chart.timeScale().fitContent();

      setStatus(
        data.candles.length.toLocaleString("en-US") +
        " candles · " +
        ranges[range].label +
        " · USD"
      );

    } catch (error) {
      if (thisRequest !== requestNumber) return;

      console.error("MOOBA chart error:", error);

      clearChart();

      setStatus(
        "Historical price data unavailable. No simulated prices are displayed."
      );
    }
  }

  buttons.forEach(button => {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.range === "24H")
    );

    button.addEventListener("click", () => {
      loadRange(button.dataset.range);
    });
  });

  loadRange(activeRange);

  window.addEventListener("beforeunload", () => {
    if (resizeObserver) {
      resizeObserver.disconnect();
    }

    if (chart) {
      chart.remove();
    }
  });
})();
