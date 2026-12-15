import { Clock, Minus, Plus, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../services/CartContext';
import FoodImage from './FoodImage';
import VegBadge from './VegBadge';

export default function FoodCard({ food, showRestaurant = false }) {
  const { cart, addItem, updateQuantity } = useCart();
  const navigate = useNavigate();

  const cartItem = (cart.items || []).find((i) => i.food_id === food.food_id);
  const qty = cartItem?.quantity || 0;
  const available = food.is_available !== false;

  const handleAdd = async () => {
    const res = await addItem(food.food_id, 1);
    if (res?.requiresAuth) {
      navigate('/auth');
    }
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-100 bg-white p-4 shadow-card transition-all duration-200 hover:shadow-card-hover sm:flex-row">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <VegBadge isVeg={food.is_veg} />
          {food.tags?.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700"
            >
              {tag}
            </span>
          ))}
          {!available && (
            <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-500">
              Sold Out
            </span>
          )}
        </div>

        <h4 className="mt-2 font-display text-base font-bold text-stone-900">{food.name}</h4>
        {showRestaurant && food.restaurant_name && (
          <p className="text-xs font-medium text-brand-600">{food.restaurant_name}</p>
        )}

        <div className="mt-1 flex items-center gap-2">
          <span className="text-base font-bold text-stone-900">₹{food.price}</span>
          {food.original_price && Number(food.original_price) > Number(food.price) && (
            <span className="text-xs text-stone-400 line-through">₹{food.original_price}</span>
          )}
          <span className="ml-2 inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
            <Star className="h-3 w-3 fill-current" />
            {Number(food.rating || 4.5).toFixed(1)}
          </span>
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-500">
          {food.description}
        </p>

        <div className="mt-2.5 flex items-center gap-3 text-[11px] text-stone-400">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" /> {food.preparation_time || 15} mins
          </span>
          <span>• {food.category}</span>
        </div>
      </div>

      <div className="relative flex w-full shrink-0 flex-col items-center sm:w-32">
        <div className="h-28 w-full overflow-hidden rounded-xl bg-stone-100 sm:w-32">
          <FoodImage
            src={food.image_url}
            alt={food.name}
            className={`h-full w-full object-cover ${!available ? 'grayscale opacity-60' : ''}`}
          />
        </div>

        <div className="-mt-4 z-10">
          {!available ? (
            <button
              disabled
              className="cursor-not-allowed rounded-xl border border-stone-200 bg-stone-100 px-4 py-1.5 text-xs font-bold text-stone-400 shadow-sm"
            >
              Unavailable
            </button>
          ) : qty > 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-2 py-1 shadow-md">
              <button
                type="button"
                onClick={() => updateQuantity(food.food_id, qty - 1)}
                className="rounded-lg p-1 text-brand-600 transition hover:bg-brand-50"
                aria-label="Decrease quantity"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[18px] text-center text-xs font-extrabold text-brand-600">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => updateQuantity(food.food_id, qty + 1)}
                className="rounded-lg p-1 text-brand-600 transition hover:bg-brand-50"
                aria-label="Increase quantity"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              className="rounded-xl border border-brand-200 bg-white px-5 py-1.5 text-xs font-extrabold uppercase tracking-wide text-brand-600 shadow-md transition hover:bg-brand-500 hover:text-white"
            >
              Add +
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
