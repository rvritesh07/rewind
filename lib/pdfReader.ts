// The one place pdf.js is loaded. AppShell warms it for students with saved papers, and because both use this same
// import the browser fetches the same files, so the service worker has what a saved paper needs offline.
export const loadPdfReader = () => import("pdfjs-dist/build/pdf");
