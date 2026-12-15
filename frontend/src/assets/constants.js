// Clean inline SVG fallback data URI when external food photography cannot load offline
export const FOOD_FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280" fill="none">
    <rect width="400" height="280" fill="#FFF4EE"/>
    <circle cx="200" cy="140" r="82" fill="#FFE4D6"/>
    <circle cx="200" cy="140" r="64" fill="#FFFFFF" stroke="#FF5A1F" stroke-width="4"/>
    <circle cx="182" cy="128" r="18" fill="#FF8A5B"/>
    <circle cx="218" cy="146" r="15" fill="#16A34A"/>
    <circle cx="195" cy="162" r="12" fill="#F59E0B"/>
    <text x="200" y="248" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="600" fill="#C23406">CraveCloud Fresh Dish</text>
  </svg>
`);

export const CATEGORIES = [
  { id: 'all', label: 'All Cuisines', emoji: '🍽️' },
  { id: 'Biryani', label: 'Biryani', emoji: '🍚' },
  { id: 'North Indian', label: 'North Indian', emoji: '🍛' },
  { id: 'Burgers', label: 'Burgers', emoji: '🍔' },
  { id: 'Pizza', label: 'Pizza', emoji: '🍕' },
  { id: 'Asian', label: 'Asian & Sushi', emoji: '🍜' },
  { id: 'Healthy', label: 'Healthy Bowls', emoji: '🥗' },
  { id: 'Desserts', label: 'Desserts', emoji: '🍰' },
  { id: 'Beverages', label: 'Beverages', emoji: '🥤' },
];

export const POPULAR_LOCATIONS = [
  'Indiranagar, Bengaluru',
  'Koramangala, Bengaluru',
  'MG Road, Bengaluru',
  'HSR Layout, Bengaluru',
  'Lavelle Road, Bengaluru',
  'Whitefield, Bengaluru',
];
