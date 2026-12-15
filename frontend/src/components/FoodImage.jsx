import { useState } from 'react';
import { FOOD_FALLBACK_SVG } from '../assets/constants';
import { resolveImageUrl } from '../services/api';

export default function FoodImage({ src, alt, className = '' }) {
  const [failed, setFailed] = useState(false);
  const resolved = !failed && src ? resolveImageUrl(src) : FOOD_FALLBACK_SVG;

  return (
    <img
      src={resolved || FOOD_FALLBACK_SVG}
      alt={alt || 'Food'}
      className={className}
      loading="lazy"
      onError={() => {
        if (!failed) setFailed(true);
      }}
    />
  );
}
