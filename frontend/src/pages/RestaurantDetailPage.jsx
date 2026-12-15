import { ArrowLeft, Clock, MapPin, MessageSquare, Search, ShoppingBag, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import FoodCard from '../components/FoodCard';
import FoodImage from '../components/FoodImage';
import { restaurantAPI } from '../services/api';
import { useCart } from '../services/CartContext';

export default function RestaurantDetailPage() {
  const { id } = useParams();
  const { cart, totalItems, setDrawerOpen } = useCart();

  const [restaurant, setRestaurant] = useState(null);
  const [menu, setMenu] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [menuSearch, setMenuSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [selectedCat, setSelectedCat] = useState('all');

  useEffect(() => {
    setLoading(true);
    restaurantAPI
      .get(id)
      .then((res) => {
        setRestaurant(res.data.restaurant);
        setMenu(res.data.menu || []);
        setReviews(res.data.reviews || []);
      })
      .catch((err) => setError(err.response?.data?.error || 'Restaurant not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-3xl bg-stone-200/70" />
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="font-display text-xl font-bold text-stone-800">{error || 'Not found'}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-bold text-brand-600 hover:underline">
          ← Back to Restaurants
        </Link>
      </div>
    );
  }

  const categories = ['all', ...new Set(menu.map((m) => m.category).filter(Boolean))];
  const filteredMenu = menu.filter((item) => {
    if (vegOnly && !item.is_veg) return false;
    if (selectedCat !== 'all' && item.category !== selectedCat) return false;
    if (menuSearch.trim()) {
      const q = menuSearch.toLowerCase();
      return (
        item.name?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-28 sm:px-6 space-y-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 hover:text-brand-600"
      >
        <ArrowLeft className="h-4 w-4" /> All Restaurants
      </Link>

      {/* Restaurant Header Card */}
      <div className="overflow-hidden rounded-3xl border border-stone-100 bg-white shadow-card">
        <div className="relative h-56 sm:h-64">
          <FoodImage
            src={restaurant.image_url}
            alt={restaurant.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-4 text-white">
            <div>
              <div className="flex items-center gap-2">
                {restaurant.offer_badge && (
                  <span className="rounded-lg bg-brand-500 px-2.5 py-0.5 text-xs font-bold">
                    {restaurant.offer_badge}
                  </span>
                )}
                <span
                  className={`rounded-lg px-2.5 py-0.5 text-xs font-bold ${
                    restaurant.is_open !== false ? 'bg-emerald-600' : 'bg-red-600'
                  }`}
                >
                  {restaurant.is_open !== false ? 'Open Now' : 'Closed'}
                </span>
              </div>
              <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-4xl">
                {restaurant.name}
              </h1>
              <p className="mt-1 text-xs text-stone-200 sm:text-sm">
                {(restaurant.cuisine_types || []).join(' • ')}
              </p>
            </div>

            <div className="rounded-2xl bg-white/95 px-4 py-2.5 text-stone-900 shadow-lg">
              <div className="flex items-center gap-1.5 text-emerald-600 font-extrabold text-base">
                <Star className="h-4 w-4 fill-current" />
                {Number(restaurant.rating || 4.5).toFixed(1)}
              </div>
              <p className="text-[11px] font-semibold text-stone-500">
                {restaurant.total_reviews || reviews.length} ratings
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-stone-600">
          <p className="max-w-xl text-sm text-stone-600">{restaurant.description}</p>
          <div className="flex flex-wrap items-center gap-4 font-semibold text-stone-700">
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-brand-500" />
              {restaurant.address}, {restaurant.city}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-brand-500" />
              {restaurant.avg_delivery_time}
            </span>
            <span>Delivery ₹{restaurant.delivery_fee}</span>
          </div>
        </div>
      </div>

      {/* Menu Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={menuSearch}
            onChange={(e) => setMenuSearch(e.target.value)}
            placeholder="Search dishes in this menu..."
            className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
              vegOnly
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-stone-200 bg-white text-stone-700'
            }`}
          >
            🌿 Veg Only
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`rounded-xl px-3 py-2 text-xs font-bold capitalize ${
                selectedCat === cat
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Menu List */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredMenu.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            No dishes match your filter in this restaurant.
          </div>
        ) : (
          filteredMenu.map((food) => <FoodCard key={food.food_id} food={food} />)
        )}
      </div>

      {/* Customer Reviews */}
      <section className="rounded-3xl border border-stone-100 bg-white p-6 shadow-card">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-stone-900">
          <MessageSquare className="h-5 w-5 text-brand-500" />
          Customer Reviews ({reviews.length})
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">
            No reviews yet. Order and share your experience!
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {reviews.map((rev) => (
              <div key={rev.review_id} className="rounded-2xl border border-stone-100 bg-stone-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-stone-900">{rev.customer_name}</span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                    <Star className="h-3 w-3 fill-current" />
                    {rev.rating}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-stone-600">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sticky Bottom Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-2xl bg-gradient-to-r from-brand-500 to-crimson-500 px-5 py-3.5 text-white shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ShoppingBag className="h-5 w-5" />
              <div>
                <p className="text-sm font-extrabold">
                  {totalItems} {totalItems === 1 ? 'Item' : 'Items'} • ₹
                  {Number(cart.bill?.total_amount || 0).toFixed(0)}
                </p>
                <p className="text-[11px] text-white/90">{cart.restaurant_name}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-brand-600 shadow hover:bg-brand-50"
            >
              View Cart →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
