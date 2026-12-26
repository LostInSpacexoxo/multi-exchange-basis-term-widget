(() => {
  if (customElements.get("basis-term")) return;
  const origin = new URL(document.currentScript?.src || location.href).origin;
  const names = {
    gateio: "Gate.io",
    kucoin: "KuCoin",
    coinbase: "Coinbase",
    hyperliquid: "Hyperliquid",
    kraken: "Kraken",
    htx: "HTX",
    binance: "Binance",
    bybit: "Bybit",
    okx: "OKX",
    bitget: "Bitget",
  };
  const palette = [
    "#599cff",
    "#37c4a4",
    "#b285fb",
    "#eb895c",
    "#ed75ad",
    "#8caf4d",
    "#d8aa32",
    "#51c7ed",
    "#958dfa",
    "#d57368",
  ];
  const color = (v) => palette[Object.keys(names).indexOf(v)];
  const signed = (n) => `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
  const price = (n) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const date = (t) =>
    new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const time = (t) => new Date(t).toISOString().slice(11, 19);
  const css = `
  :host{display:block;container-type:inline-size;--bg:#0d1119;--panel:#141a25;--line:#26303f;--fg:#edf3ff;--muted:#9baac0;--up:#56dfbf;--down:#ff8995;--tint:#15352f;color-scheme:dark}
  :host([theme=light]){--bg:#f4f6fb;--panel:#fff;--line:#dfe4ec;--fg:#172036;--muted:#576783;--up:#00755e;--down:#b43147;--tint:#e0f6ee;color-scheme:light}
  *{box-sizing:border-box}main{background:var(--bg);color:var(--fg);font:13px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;padding:clamp(12px,2.4cqw,32px);min-height:320px}
  article{max-width:1380px;margin:auto}header,.heading,.switch,.bar,footer{display:flex;align-items:center;gap:12px}
  header{margin:0 0 22px;flex-wrap:wrap}
  h1,h2{margin:0;font-weight:600;letter-spacing:-.03em}h1{font-size:22px;margin-right:auto}h2{font-size:16px}
  .logo{color:var(--up)}.switch{padding:3px;border:1px solid var(--line);border-radius:8px;gap:2px}
  button,select{cursor:pointer;background:transparent;color:var(--muted);font:600 12px system-ui;border:none;border-radius:5px;padding:6px 12px}
  select,.theme{border:1px solid var(--line);background:var(--panel);color:var(--fg);padding:7px 10px}
  .theme{font-size:18px;line-height:20px}
  button:hover,button[aria-pressed=true]{color:var(--fg);background:var(--line)}
  small,footer,.status,.note,.unit{color:var(--muted);font-size:12px}
  .status{margin-right:8px}.status.live:before{content:"";display:inline-block;width:7px;height:7px;background:var(--up);border-radius:50%;margin-right:7px}
  .grid{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(320px,1fr);gap:16px}
  section{border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:18px 20px;min-width:0}
  .heading,footer{justify-content:space-between;flex-wrap:wrap}.heading{margin-bottom:14px}
  .chart{width:100%;height:238px;display:block;overflow:visible}
  .chart text{fill:var(--muted);font:12px system-ui}
  .legend{display:flex;flex-wrap:wrap;gap:5px 15px;color:var(--muted);font-size:12px}
  i{display:inline-block;border-radius:50%;height:8px;width:8px;margin-right:7px}
  .bar{margin:8px 0;gap:8px;font-size:12px}.bar span{width:100px}.bar b{width:74px;text-align:right;font-weight:600}
  .track{flex:1;background:var(--line);border-radius:2px;height:6px}.fill{height:100%;border-radius:2px;background:currentColor}
  .pos{color:var(--up)}.neg{color:var(--down)}
  .markets{margin-top:16px;padding:18px 0 3px;overflow:hidden}.markets .heading{padding:0 20px}
  .scroll{overflow:auto}table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:13px}
  th,td{padding:11px 14px;text-align:right;border-top:1px solid var(--line)}th{font-size:12px;color:var(--muted);font-weight:500}
  td:first-child,th:first-child{text-align:left;padding-left:20px}td:last-child,th:last-child{padding-right:20px}
  tbody tr:hover{background:var(--bg)}.venue{font-weight:600}.venue small{margin-left:7px;font-weight:400;font-size:10px}
  .badge{border-radius:5px;padding:3px 7px;font-size:11px;text-transform:capitalize;color:var(--muted);background:var(--line)}
  .contango{background:var(--tint);color:var(--up)}.backwardation{background:#ff60751a;color:var(--down)}
  footer{margin-top:14px}.empty{padding:56px 10px;text-align:center;color:var(--muted)}
  @container(max-width:820px){.grid{grid-template-columns:1fr}section{padding:15px}.status{order:5;width:100%}header{gap:8px;margin-bottom:14px}h1{font-size:18px}button{padding:5px 8px}td:first-child,th:first-child{position:sticky;left:0;background:var(--panel);padding-left:12px}}
  @container(max-width:410px){.logo{display:none}h1{font-size:16px}.theme{padding:5px}.bar span{width:85px}.heading{gap:6px}.venue small{display:none}}
  `;
  // Only constant templates go into innerHTML. All feed text goes through textContent.
  function node(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }
  function svg(parent, tag, attributes, text) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }
  function dot(parent, venue) {
    node(parent, "i").style.background = color(venue);
    parent.append(names[venue]);
  }
  function chart(parent, curves) {
    parent.replaceChildren();
    const plot = svg(parent, "svg", {
      class: "chart",
      role: "img",
      "aria-label": "Basis in basis points by maturity",
    });
    const w = Math.max(210, plot.clientWidth),
      h = 202;
    const series = curves.map((c) => ({
      venue: c.venue,
      points: [{ expiry: -1, basisBps: 0 }, { ...c.perp, expiry: 0 }, ...c.dated],
    }));
    const points = series.flatMap((s) => s.points);
    const min = Math.min(0, ...points.map((p) => p.basisBps)),
      max = Math.max(0, ...points.map((p) => p.basisBps));
    const pad = Math.max((max - min) * 0.09, 0.1);
    const dates = [...new Set(points.map((p) => p.expiry))].sort((a, b) => a - b);
    const step = (w - 77) / (dates.length - 1);
    const x = (t) => 44 + step * dates.indexOf(t);
    const y = (n) => 8 + ((max + pad - n) / (max - min + pad * 2)) * h;
    const label = (t) => (t === -1 ? "Spot" : t === 0 ? "Perp" : date(t));
    for (let i = 0; i <= 4; i++) {
      const n = min + ((max - min || 0.1) * i) / 4;
      svg(plot, "line", {
        x1: 44,
        x2: w - 10,
        y1: y(n),
        y2: y(n),
        stroke: "var(--line)",
        "stroke-dasharray": "3 4",
      });
      svg(
        plot,
        "text",
        { x: 36, y: y(n) + 4, "text-anchor": "end" },
        n.toFixed(max - min < 1 ? 2 : 1),
      );
    }
    svg(plot, "line", {
      x1: 44,
      x2: w - 10,
      y1: y(0),
      y2: y(0),
      stroke: "var(--muted)",
      opacity: 0.6,
    });
    dates.forEach((t, i) => {
      if (i === 0 || (i * step >= 44 && (dates.length - 1 - i) % Math.ceil(50 / step) === 0))
        svg(plot, "text", { x: x(t), y: 231, "text-anchor": "middle" }, label(t));
    });
    const legend = node(parent, "div", undefined, "legend");
    for (const { venue, points } of series) {
      const stroke = color(venue);
      svg(plot, "polyline", {
        points: points.map((p) => `${x(p.expiry)},${y(p.basisBps)}`).join(" "),
        stroke,
        fill: "none",
        "stroke-width": 2,
        "stroke-linejoin": "round",
      });
      for (const p of points) {
        const circle = svg(plot, "circle", {
          cx: x(p.expiry),
          cy: y(p.basisBps),
          r: 4,
          fill: stroke,
          stroke: "var(--panel)",
          "stroke-width": 1.5,
        });
        const details =
          p.carryPct === undefined ? "" : ` · ${signed(p.carryPct)}% APR · ${p.regime}`;
        svg(
          circle,
          "title",
          {},
          `${names[venue]} · ${p.symbol ?? label(p.expiry)} · ${signed(p.basisBps)} bp${details}`,
        );
      }
      dot(node(legend, "span"), venue);
    }
  }
  function bars(parent, curves, mode) {
    parent.replaceChildren();
    const rows = curves
      .flatMap((c) => {
        const leg = mode === "funding" ? c.perp : c.dated[0];
        return leg ? [{ venue: c.venue, value: leg.carryPct }] : [];
      })
      .sort((a, b) => b.value - a.value);
    if (!rows.length) node(parent, "p", "No dated contracts available", "empty");
    const scale = Math.max(...rows.map((r) => Math.abs(r.value)), 0.01);
    for (const { venue, value } of rows) {
      const row = node(parent, "div", undefined, "bar");
      dot(node(row, "span"), venue);
      const cls = value < 0 ? "neg" : "pos";
      const fill = node(node(row, "div", undefined, "track"), "div", undefined, `fill ${cls}`);
      fill.style.width = `${(Math.abs(value) / scale) * 100}%`;
      node(row, "b", `${signed(value)}%`, cls);
    }
  }
  function table(parent, curves, errors) {
    parent.replaceChildren();
    for (const c of curves) {
      const row = node(parent, "tr");
      const venue = node(row, "td", undefined, "venue");
      dot(venue, c.venue);
      node(venue, "small", c.currency);
      node(row, "td", price(c.spot));
      node(
        row,
        "td",
        price(c.perp.mark) + (c.perp.currency === c.currency ? "" : ` ${c.perp.currency}`),
      ).title = `Index ${price(c.perp.index)} · ${c.perp.intervalHours}h funding`;
      function metric(n, unit = "") {
        node(
          row,
          "td",
          n === undefined ? "—" : signed(n) + unit,
          n === undefined ? "" : n < 0 ? "neg" : "pos",
        );
      }
      metric(c.perp.basisBps);
      metric(c.perp.carryPct, "%");
      const f = c.dated[0];
      const expiry = node(row, "td", f ? date(f.expiry) : c.datedUnavailable ? "Unavailable" : "—");
      if (f) expiry.title = `${f.symbol} · ${new Date(f.expiry).toUTCString()}`;
      node(row, "td", f ? `${price(f.price)} ${f.currency}` : "—");
      metric(f?.basisBps);
      metric(f?.carryPct, "%");
      const regime = c.perp.regime;
      node(node(row, "td"), "span", regime, `badge ${regime}`);
    }
    for (const venue of errors) {
      const row = node(parent, "tr");
      dot(node(row, "td"), venue);
      node(row, "td", "Venue unavailable", "note").colSpan = 9;
    }
  }
  class BasisTerm extends HTMLElement {
    static observedAttributes = ["asset", "venues", "theme"];
    constructor() {
      super();
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${css}</style><main><article>
      <header><svg class="logo" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M2 25 12 16 19 19 30 7M2 17 12 8 19 11 26 4M2 31 12 23 19 26 30 15"/></svg>
      <h1>Basis monitor</h1><div role="status" class="status"></div>
      <div class="switch"><button>BTC</button><button>ETH</button></div><button class="theme" aria-label="Toggle theme"></button></header>
      <div class="grid"><section><div class="heading"><h2>Basis curve <small>bp</small></h2><select aria-label="Chart venue"></select></div><div class="plot"></div></section>
      <section><div class="heading"><h2>Annualized carry</h2><select aria-label="Carry type"><option value="funding">Funding</option><option value="roll">Front roll</option></select></div><div class="bars"></div></section></div>
      <section class="markets"><div class="heading"><h2>Venue comparison</h2><span class="note"></span></div>
      <div class="scroll"><table><thead><tr><th>Venue</th><th>Spot</th><th>Perp mark</th><th>Basis · bp</th><th>Funding APR</th><th>Front expiry</th><th>Future</th><th>Basis · bp</th><th>Roll APR</th><th>Perp regime</th></tr></thead><tbody></tbody></table></div></section>
      <footer><span>Simple annualization · 365 days · USD, USDT and USDC at parity</span><span>Public markets · 10s refresh</span></footer>
      </article></main>`;
      this.find = (selector) => root.querySelector(selector);
      this.status = this.find(".status");
      this.plot = this.find(".plot");
      this.mode = this.find("section:nth-child(2) select");
      this.focusVenue = this.find("select");
      this.mode.onchange = this.focusVenue.onchange = () => this.draw();
      this.assets = root.querySelectorAll(".switch button");
      for (const button of this.assets)
        button.onclick = () => this.setAttribute("asset", button.textContent);
      this.find(".theme").onclick = () =>
        this.setAttribute("theme", this.getAttribute("theme") === "light" ? "dark" : "light");
      this.observer = new ResizeObserver(() => this.draw());
    }
    connectedCallback() {
      this.observer.observe(this.plot);
      this.start();
    }
    disconnectedCallback() {
      this.observer.disconnect();
      this.stop();
    }
    stop() {
      clearTimeout(this.timer);
      this.request?.abort();
    }
    attributeChangedCallback(name, old, value) {
      if (!this.isConnected || old === value) return;
      if (name === "theme") this.theme();
      else this.start();
    }
    theme() {
      this.find(".theme").textContent = this.getAttribute("theme") === "light" ? "☾" : "☼";
    }
    start() {
      this.stop();
      this.theme();
      this.data = null;
      this.status.textContent = "Connecting…";
      this.status.className = "status";
      this.find(".note").textContent = "";
      this.find("tbody").replaceChildren();
      this.find(".bars").replaceChildren();
      this.plot.replaceChildren();
      const asset = this.getAttribute("asset") ?? "BTC";
      const venues = this.getAttribute("venues")?.split(",") ?? Object.keys(names);
      for (const b of this.assets) b.setAttribute("aria-pressed", String(asset === b.textContent));
      if (
        !["BTC", "ETH"].includes(asset) ||
        !venues.every((v) => Object.hasOwn(names, v)) ||
        new Set(venues).size !== venues.length
      ) {
        this.status.textContent = "Invalid asset or venues";
        return;
      }
      this.focusVenue.replaceChildren(
        new Option("All venues", ""),
        ...venues.map((v) => new Option(names[v], v)),
      );
      const url = new URL("/api/basis", origin);
      url.search = new URLSearchParams({ asset, venues: venues.join(",") });
      const request = new AbortController();
      this.request = request;
      const poll = async () => {
        try {
          const response = await fetch(url, {
            credentials: "omit",
            referrerPolicy: "no-referrer",
            redirect: "error",
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
          });
          if (!response.ok) throw new Error();
          const data = await response.json();
          if (request.signal.aborted) return;
          this.data = data;
          this.draw();
          this.status.textContent = `${data.curves.length}/${venues.length} venues · ${time(data.asOf)} UTC`;
          this.status.className = data.curves.length ? "status live" : "status";
        } catch {
          if (request.signal.aborted) return;
          this.status.className = "status";
          this.status.textContent = this.data
            ? "Stale data · retrying"
            : "Feed unavailable · retrying";
        }
        if (!request.signal.aborted) this.timer = setTimeout(poll, 10000);
      };
      poll();
    }
    draw() {
      if (!this.data) return;
      const { curves, errors, ranking } = this.data;
      const selected = curves.filter(
        (c) => !this.focusVenue.value || c.venue === this.focusVenue.value,
      );
      if (selected.length) chart(this.plot, selected);
      else {
        this.plot.replaceChildren();
        node(this.plot, "p", "No curve available", "empty");
      }
      bars(this.find(".bars"), curves, this.mode.value);
      table(this.find("tbody"), curves, errors);
      const best = ranking[0];
      this.find(".note").textContent = best
        ? `Highest carry · ${names[best.venue]} ${best.symbol}  ${signed(best.carryPct)}%`
        : "No quotes";
    }
  }
  customElements.define("basis-term", BasisTerm);
  window.BasisTerm = {
    mount(target, options = {}) {
      const el = document.createElement("basis-term");
      for (const [name, value] of Object.entries(options)) {
        if (!BasisTerm.observedAttributes.includes(name))
          throw new Error("Unsupported widget option");
        el.setAttribute(name, value);
      }
      (typeof target === "string" ? document.querySelector(target) : target).append(el);
      return el;
    },
  };
})();
