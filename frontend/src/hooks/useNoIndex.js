import { useEffect } from 'react';

/** Private, one-person pages (renewal links, payment confirmations) should never appear in search results. */
export default function useNoIndex() {
  useEffect(() => {
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex,nofollow';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
}
