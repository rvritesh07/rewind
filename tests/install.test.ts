import { test } from "node:test";
import assert from "node:assert/strict";

// shouldOfferInstall decides whether a student sees the "Add to Home Screen" card. On an iPhone it is also what
// gates notifications, so getting its answer wrong either nags everyone or silently cuts iPhones off from push.

type Win = { __rwInstall?: unknown };
const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;

function setup({ standalone = false, ios = false, box = false, visits = 3 }) {
  store.clear();
  store.set("rw-visits", String(visits));
  const win: Win = box ? { __rwInstall: { prompt: () => {} } } : {};
  g.window = win;
  g.matchMedia = () => ({ matches: standalone });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userAgent: ios ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)" : "Mozilla/5.0 (Linux; Android 13)", maxTouchPoints: ios ? 5 : 0, standalone: undefined } });
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  };
}

// the module keeps no state of its own: it reads window / navigator / localStorage on each call, so one import is enough
const load = async () => await import("../lib/install");

test("an iPhone that has not installed the app is offered the Home Screen", async () => {
  setup({ ios: true });
  const { shouldOfferInstall, canInstall } = await load();
  assert.equal(canInstall(), false);          // Safari gives no install box
  assert.equal(shouldOfferInstall(), true);   // …so the card shows the two steps instead
});

test("Android with the browser's own install box is offered it", async () => {
  setup({ box: true });
  const { shouldOfferInstall, canInstall } = await load();
  assert.equal(canInstall(), true);
  assert.equal(shouldOfferInstall(), true);
});

test("the app already on the Home Screen is never offered again", async () => {
  setup({ ios: true, standalone: true });
  const { shouldOfferInstall, installed } = await load();
  assert.equal(installed(), true);
  assert.equal(shouldOfferInstall(), false);
});

test("a browser with no install box and no steps to give is left alone", async () => {
  setup({}); // Android-looking, but the box never arrived (e.g. Firefox, or already dismissed by the browser)
  const { shouldOfferInstall } = await load();
  assert.equal(shouldOfferInstall(), false);
});

test("a first-time reader's first page is never blocked", async () => {
  setup({ ios: true, visits: 1 });
  const { shouldOfferInstall, countVisit } = await load();
  assert.equal(shouldOfferInstall(), false);
  countVisit();                              // they came back
  assert.equal(shouldOfferInstall(), true);
});

test("'Not now' keeps the card away for ten days, then lets it back", async () => {
  setup({ ios: true });
  const { shouldOfferInstall, installLater } = await load();
  installLater();
  assert.equal(shouldOfferInstall(), false);
  store.set("rw-install-later", String(Date.now() - 11 * 86400_000));
  assert.equal(shouldOfferInstall(), true);
});
