if (process.env.RUN_LIVE_TESTS !== "1") {
  console.error("Set RUN_LIVE_TESTS=1 to enable public network requests.");
  process.exit(1);
}
const { fetchSnapshot, venues } = await import("../dist/index.js");
const result = await fetchSnapshot();
for (const venue of venues) {
  const curve = result.curves.find((c) => c.venue === venue);
  console.log(venue, curve ? "PASS" : "FAIL", curve ? `(${curve.dated.length} dated)` : "");
}
if (result.errors.length) process.exitCode = 1;
