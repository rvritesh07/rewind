import { strict as a } from "node:assert";
import test from "node:test";
import { pickIcon } from "../scripts/logos";

const page = (head: string) => `<html><head>${head}</head><body></body></html>`;
const SITE = "https://www.example.ac.in/";

test("it takes the biggest icon a site declares", async () => {
  const html = page(`<link rel="icon" sizes="16x16" href="/small.png">
    <link rel="apple-touch-icon" sizes="180x180" href="/big.png">
    <link rel="icon" sizes="32x32" href="/mid.png">`);
  a.equal(await pickIcon(html, SITE), "https://www.example.ac.in/big.png");
});

test("relative, root-relative and absolute hrefs all resolve", async () => {
  a.equal(await pickIcon(page('<link rel="icon" href="images/f.png">'), "https://x.ac.in/about/"), "https://x.ac.in/about/images/f.png");
  a.equal(await pickIcon(page('<link rel="icon" href="/f.png">'), "https://x.ac.in/about/"), "https://x.ac.in/f.png");
  a.equal(await pickIcon(page('<link rel="icon" href="https://cdn.x.ac.in/f.png">'), SITE), "https://cdn.x.ac.in/f.png");
});

test("it skips what sharp would make a mess of, and falls back", async () => {
  a.equal(await pickIcon(page('<link rel="icon" href="/logo.svg">'), SITE), "https://www.example.ac.in/favicon.ico", "an SVG wordmark");
  a.equal(await pickIcon(page('<link rel="icon" href="data:image/png;base64,iVBOR">'), SITE), "https://www.example.ac.in/favicon.ico", "inline data");
  a.equal(await pickIcon(page("<title>No icon here</title>"), SITE), "https://www.example.ac.in/favicon.ico", "nothing declared");
  a.equal(await pickIcon("", SITE), "https://www.example.ac.in/favicon.ico", "the home page never loaded");
});
