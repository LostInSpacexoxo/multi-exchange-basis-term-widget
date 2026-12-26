# Basis term widget v0.1.0

## Goal
Deliver a public-data spot, perpetual and dated futures comparison for ten exchanges as a strict typed ESM package, CLI, local proxy and embeddable browser widget.

## Decisions
- Use only keyless public methods of the ten Siebly REST SDKs. Discover active contracts and preserve native quote currencies, funding periods and exact expiry timestamps. Isolate venue failures and report unavailable legs honestly.
- Compare each derivative to its own venue's spot. Use simple ACT/365 annualization, rank signed carry from high to low, and distinguish contango, flat and backwardation.
- Serve static assets, iframe and JSON or SSE from a loopback server with bounded inputs, request limits and shared cached reads. Expose no credential configuration. Support script, custom element, mount helper and iframe with light and dark themes.
- Keep production endpoints out of development and offline tests. Require explicit opt-in to live testing.

## Acceptance criteria
All ten clients normalize public responses. Missing dated markets still yield a useful curve. CLI snapshot, watch, serve and embed, the typed API and browser views work from the installed package. The package ships only distributable assets, declarations and documentation and passes the privacy scan.

## Test plan
Test numeric edge cases and ranking, exercise real SDK clients against local fixtures, and test CLI, widget and HTTP behavior offline. Run strict typecheck, build, lint, tests, negative live gate and isolated tarball verification including a typed consumer.

## Implementation scope
- Support BTC and ETH as a bounded set across venues. Snapshot times are local UTC milliseconds. Use Coinbase Advanced Trade Global for USDC perpetuals and Advanced Trade for USD spot and listed expiries. Compare USD-family quotes at parity and document wrapped spot and currency risks.
- The proxy shares one all-venue snapshot per asset across filtered views and SSE subscribers. Browser polling omits credentials and referrers. CLI watch and the proxy refresh at a minimum of five seconds.
