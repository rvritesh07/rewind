import { strict as a } from "node:assert";
import test from "node:test";
import { ldJson } from "../lib/ld";

test("several nodes become one object with a context, not a bare array", () => {
  const out = JSON.parse(ldJson([{ "@type": "WebSite", name: "Rewind" }, { "@type": "Organization", name: "Rewind" }]));
  // a reader doing r["@context"].toLowerCase() used to get undefined here, and threw
  a.equal(out["@context"], "https://schema.org");
  a.equal(out["@graph"].length, 2);
  a.equal(out["@graph"][0]["@type"], "WebSite");
});

test("one node is written flat, and its own context is not repeated", () => {
  const out = JSON.parse(ldJson({ "@context": "https://schema.org", "@type": "Article", headline: "Hi" }));
  a.equal(out["@context"], "https://schema.org");
  a.equal(out["@type"], "Article");
  a.equal(out["@graph"], undefined);
});

test("a stray angle bracket can't end the script tag", () => {
  a.ok(!ldJson({ "@type": "Article", headline: "</script><img src=x>" }).includes("</script>"));
});
