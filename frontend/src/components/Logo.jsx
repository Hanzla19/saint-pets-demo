import { useState } from 'react';
import PawIcon from './PawIcon';

/**
 * Drop the client's logo at public/brand/logo.png (light version: public/brand/logo-light.png)
 * and it is used automatically. Until then, a wordmark is shown.
 */
export default function Logo({ light = false, className = '' }) {
  const [useImg, setUseImg] = useState(true);
  const src = light ? '/brand/logo-light.png' : '/brand/logo.png';
  if (useImg) {
    return <img src={src} alt="Saint Pets" className={`h-10 w-auto ${className}`} onError={() => setUseImg(false)} />;
  }
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} aria-label="Saint Pets">
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${light ? 'bg-champagne text-forest' : 'bg-forest text-champagne'}`}>
        <PawIcon className="h-6 w-6" />
      </span>
      <span className={`font-display text-2xl font-semibold tracking-tight ${light ? 'text-cream' : 'text-forest'}`} style={{ fontVariationSettings: "'SOFT' 100" }}>
        Saint Pets
      </span>
    </span>
  );
}
