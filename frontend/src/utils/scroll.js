export const lenisRef = { current: null };

export function scrollToSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  // The page's CSS scroll-padding-top (5rem, under the fixed navbar) is honoured by both paths: no extra offset here.
  if (lenisRef.current) lenisRef.current.scrollTo(el, { duration: 1.2 });
  else el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
export function scrollToTop() {
  if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
  else window.scrollTo(0, 0);
}
