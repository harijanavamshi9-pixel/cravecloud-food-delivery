export default function VegBadge({ isVeg = true, size = 'sm' }) {
  const boxClass = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const dotClass = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5';

  return (
    <span
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex items-center justify-center rounded-sm border ${boxClass} ${
        isVeg ? 'border-emerald-600' : 'border-red-600'
      }`}
    >
      <span
        className={`rounded-full ${dotClass} ${isVeg ? 'bg-emerald-600' : 'bg-red-600'}`}
      />
    </span>
  );
}
