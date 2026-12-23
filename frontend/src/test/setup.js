import '@testing-library/jest-dom/vitest';

// jsdom lacks these browser APIs that framer-motion / our hooks use.
class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
globalThis.IntersectionObserver = globalThis.IntersectionObserver || IO;
globalThis.ResizeObserver = globalThis.ResizeObserver || IO;
if (typeof window !== 'undefined') {
window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } }));
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
}
