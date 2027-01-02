// The one place pdf.js is loaded. AppShell warms it for students with saved papers, and because both use this same
// import the browser fetches the same files, so the service worker has what a saved paper needs offline.
// The legacy build carries polyfills for older phones (plain pdf.js 4 needs Safari 17.4 / Chrome 119).
export const loadPdfReader = () => import("pdfjs-dist/legacy/build/pdf.mjs");
// Copied from node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs; then run through scripts/old-browsers.mjs; must match the reader's version exactly, so a
// new version gets a new name (browsers keep the old file up to 7 days). Also named in public/sw.js and next.config.mjs.
export const PDF_WORKER = "/pdf.worker.v4.min.js";
// shortcut: public/pdf.worker.min.js (pdf.js 3.11) stays for tabs opened before the switch, which still ask for it;
// delete it after 8 January 2027.
