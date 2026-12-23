import { useState } from 'react';
import { PawPrint } from 'lucide-react';

/**
 * Photography slot. Drop files into public/photos/ using the names referenced in each section
 * and they appear automatically. Until then a quiet tile holds the space.
 */
export default function Photo({ src, alt, className = '', hint }) {
  const [failed, setFailed] = useState(false);
  if (!failed) {
    return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div role="img" aria-label={alt} className={`grid h-full w-full place-items-center bg-gradient-to-br from-sage to-sage-300 text-forest/60 ${className}`}>
      <div className="text-center">
        <PawPrint className="mx-auto h-10 w-10" aria-hidden="true" />
        {import.meta.env.DEV && hint && <p className="mt-2 px-3 text-xs">Add {hint}</p>}
      </div>
    </div>
  );
}
