import { Clock, MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import FoodImage from './FoodImage';

export default function RestaurantCard({ restaurant }) {
  const isOpen = restaurant.is_open !== false;

  return (
    <Link
      to={`/restaurants/${restaurant.restaurant_id}`}
      className="group block overflow-hidden rounded-2xl border border-stone-100 bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover"
    >
      <div className="relative h-48 overflow-hidden bg-stone-100">
        <FoodImage
          src={restaurant.image_url}
          alt={restaurant.name}
          className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
            !isOpen ? 'grayscale opacity-75' : ''
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

        {restaurant.offer_badge && (
          <span className="absolute left-3 top-3 rounded-lg bg-brand-500 px-2.5 py-1 text-xs font-bold tracking-wide text-white shadow">
            {restaurant.offer_badge}
          </span>
        )}

        {!isOpen && (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-900/50 backdrop-blur-[1px]">
            <span className="rounded-full bg-white/95 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-stone-900">
              Currently Closed
            </span>
          </div>
        )}

        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
          <div className="min-w-0 pr-2">
            <h3 className="truncate font-display text-lg font-bold leading-tight">
              {restaurant.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-stone-200">
              <MapPin className="h-3 w-3 shrink-0" />
              {restaurant.area}, {restaurant.city}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-bold text-white shadow">
            <Star className="h-3 w-3 fill-current" />
            {Number(restaurant.rating || 4.5).toFixed(1)}
          </span>
        </div>
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
          <span className="truncate font-medium text-stone-700">
            {(restaurant.cuisine_types || []).join(' • ')}
          </span>
          <span className="shrink-0 font-semibold text-stone-700">
            ₹{restaurant.cost_for_two || 500} for two
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500">
          <span className="flex items-center gap-1.5 font-medium text-stone-700">
            <Clock className="h-3.5 w-3.5 text-brand-500" />
            {restaurant.avg_delivery_time || '25-30 mins'}
          </span>
          <span>
            {Number(restaurant.delivery_fee || 0) === 0
              ? 'Free Delivery'
              : `₹${restaurant.delivery_fee} delivery`}
          </span>
        </div>

        {restaurant.matching_items?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {restaurant.matching_items.slice(0, 2).map((item) => (
              <span
                key={item.food_id}
                className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700"
              >
                {item.name} • ₹{item.price}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
