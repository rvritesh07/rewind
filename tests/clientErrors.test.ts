import { strict as a } from "node:assert";
import test from "node:test";
import { judge, shouldReload, GAP_MS } from "../lib/clientErrors";

test("an in-app browser's own bridge is not our bug", () => {
  a.equal(judge("Uncaught ReferenceError: WebViewJavascriptBridge is not defined"), "drop");
  a.equal(judge("ReferenceError: _AutofillCallbackHandler is not defined"), "drop");
  a.equal(judge("undefined is not an object (evaluating 'window.ReactNativeWebView.postMessage')"), "drop");
});

test("a page left open across a deploy reloads instead of filing a bug", () => {
  a.equal(judge("Loading chunk 1665 failed. (missing: https://rewindpyq.com/_next/static/chunks/1665.28c3.js)"), "reload");
  a.equal(judge("ChunkLoadError"), "reload");
  a.equal(judge("Failed to fetch dynamically imported module: /_next/static/x.js"), "reload");
});

test("the old noise still goes, and real crashes still come through", () => {
  a.equal(judge("Script error."), "drop");
  a.equal(judge(""), "drop");
  a.equal(judge("  "), "drop");
  a.equal(judge("Minified React error #418; visit https://react.dev/errors/418"), "report");
  a.equal(judge("TypeError: undefined is not an object (evaluating 'r[\"@context\"].toLowerCase')"), "report");
});

test("a reload can't loop", () => {
  const now = 1_700_000_000_000;
  a.equal(shouldReload(now, null), true, "first time");
  a.equal(shouldReload(now, String(now - 1000)), false, "just reloaded");
  a.equal(shouldReload(now, String(now - GAP_MS - 1)), true, "long enough ago");
  a.equal(shouldReload(now, "nonsense"), true, "a junk value doesn't wedge it shut");
});
