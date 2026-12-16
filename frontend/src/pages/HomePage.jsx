import { Filter, Flame, Search, SlidersHorizontal, Sparkles, Star, Tag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORIES } from '../assets/constants';
import FoodCard from '../components/FoodCard';
import RestaurantCard from '../components/RestaurantCard';
import { foodAPI, restaurantAPI } from '../services/api';
import { useAuth } from '../services/AuthContext';

export default function HomePage() {
  const { selectedLocation } = useAuth();
  const [restaurants, setRestaurants] = useState([]);
  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [wakingUp, setWakingUp] = useState(false);
  const [error, setError] = useState('');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('rating');

  const fetchCatalog = async () => {
    setLoading(true);
    setWakingUp(false);
    setError('');
    const wakeTimer = setTimeout(() => setWakingUp(true), 3000);
    try {
      const params = {
        sort_by: sortBy,
        ...(searchQuery.trim() && { q: searchQuery.trim() }),
        ...(category !== 'all' && { category }),
        ...(vegOnly && { is_veg: 'true' }),
        ...(minRating && { min_rating: minRating }),
        ...(maxPrice && { max_price: maxPrice }),
      };

      const [restRes, foodRes] = await Promise.all([
        restaurantAPI.list(params),
        foodAPI.list({
          ...(searchQuery.trim() && { q: searchQuery.trim() }),
          ...(category !== 'all' && { category }),
          ...(vegOnly && { is_veg: 'true' }),
          ...(minRating && { min_rating: minRating }),
          ...(maxPrice && { max_price: maxPrice }),
        }),
      ]);
      setRestaurants(restRes.data.restaurants || []);
      setFoods(foodRes.data.foods || []);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Backend server is waking up or unreachable. Please click Retry in a few seconds.'
      );
    } finally {
      clearTimeout(wakeTimer);
      setWakingUp(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchCatalog, 220);
    return () => clearTimeout(timer);
  }, [searchQuery, category, vegOnly, minRating, maxPrice, sortBy]);

  return (
    <div className="pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-50 via-[#FFFBF7] to-amber-50 border-b border-brand-100/70">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3.5 py-1 text-xs font-bold text-brand-600 shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
                Delivering hot to {selectedLocation}
              </div>
              <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-stone-900 sm:text-5xl leading-[1.12]">
                Craving something{' '}
                <span className="bg-gradient-to-r from-brand-500 to-crimson-500 bg-clip-text text-transparent">
                  extraordinary?
                </span>
              </h1>
              <p className="mt-3 max-w-xl text-sm text-stone-600 sm:text-base">
                Order from top-rated kitchens near you with real-time AWS SNS order updates,
                curated coupons, and express doorstep delivery.
              </p>

              {/* Hero Search Input */}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search for biryani, burgers, pizza, or restaurants..."
                    className="w-full rounded-2xl border border-stone-200 bg-white py-3.5 pl-12 pr-4 text-sm font-medium text-stone-900 shadow-card focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchCatalog}
                  className="rounded-2xl bg-gradient-to-r from-brand-500 to-crimson-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg transition hover:opacity-95"
                >
                  Find Food
                </button>
              </div>

              {/* Coupon Strip */}
              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
                <span className="flex items-center gap-1 font-bold text-stone-700">
                  <Tag className="h-3.5 w-3.5 text-brand-500" /> Active Offers:
                </span>
                {[
                  { code: 'WELCOME50', text: '50% OFF (above ₹199)' },
                  { code: 'FEAST20', text: '20% OFF (above ₹299)' },
                  { code: 'FREEDEL', text: 'Free Delivery' },
                ].map((offer) => (
                  <span
                    key={offer.code}
                    className="rounded-lg border border-brand-200 bg-white px-2.5 py-1 font-semibold text-brand-700"
                  >
                    <strong className="font-extrabold">{offer.code}</strong> • {offer.text}
                  </span>
                ))}
              </div>
            </div>

            {/* Hero Visual Card */}
            <div className="hidden lg:col-span-5 lg:block">
              <div className="relative rounded-3xl bg-white p-3 shadow-2xl border border-brand-100">
                <img
                  src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80"
                  alt="Gourmet spread"
                  className="h-72 w-full rounded-2xl object-cover"
                />
                <div className="mt-3 flex items-center justify-between px-2 py-1">
                  <div>
                    <p className="font-display text-sm font-bold text-stone-900">
                      Live Kitchen Tracking
                    </p>
                    <p className="text-xs text-stone-500">
                      Instant SNS updates from stove to doorstep
                    </p>
                  </div>
                  <span className="flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white">
                    <Flame className="h-3.5 w-3.5" /> 25 min avg
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 space-y-8">
        {/* Category Carousel */}
        <div>
          <h2 className="font-display text-xl font-bold text-stone-900">
            What&apos;s on your mind?
          </h2>
          <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-2">
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'border-brand-500 bg-brand-500 text-white shadow-md'
                      : 'border-stone-200 bg-white text-stone-700 hover:border-brand-300 hover:bg-brand-50'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
              <SlidersHorizontal className="h-4 w-4 text-brand-500" /> Filters
            </span>

            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                vegOnly
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
              }`}
            >
              🌿 Pure Veg
            </button>

            <select
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 focus:border-brand-500 focus:outline-none"
            >
              <option value="">Any Rating</option>
              <option value="4.5">Rating 4.5+</option>
              <option value="4.0">Rating 4.0+</option>
            </select>

            <select
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 focus:border-brand-500 focus:outline-none"
            >
              <option value="">Any Price</option>
              <option value="250">Dishes under ₹250</option>
              <option value="350">Dishes under ₹350</option>
              <option value="450">Dishes under ₹450</option>
            </select>

            {(searchQuery || category !== 'all' || vegOnly || minRating || maxPrice) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategory('all');
                  setVegOnly(false);
                  setMinRating('');
                  setMaxPrice('');
                }}
                className="text-xs font-bold text-brand-600 hover:underline"
              >
                Reset all
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-stone-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 focus:border-brand-500 focus:outline-none"
            >
              <option value="rating">Sort: Top Rated</option>
              <option value="delivery_time">Sort: Fastest Delivery</option>
              <option value="cost_low">Sort: Cost Low to High</option>
              <option value="cost_high">Sort: Cost High to Low</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={fetchCatalog}
              className="rounded-xl bg-red-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        )}

        {/* Restaurants Grid */}
        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-stone-900">
              {searchQuery ? `Restaurants matching "${searchQuery}"` : 'Top Restaurants Near You'}
            </h2>
            <span className="text-xs font-semibold text-stone-500">
              {restaurants.length} places found
            </span>
          </div>

          {loading ? (
            <div className="mt-5 space-y-4">
              {wakingUp && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
                  Waking up cloud backend on Render — first load can take 30–45 seconds...
                </div>
              )}
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-72 animate-pulse rounded-2xl bg-stone-200/70" />
                ))}
              </div>
            </div>
          ) : restaurants.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-stone-200 bg-white p-10 text-center">
              <p className="font-display text-lg font-bold text-stone-800">
                No restaurants match your filters
              </p>
              <p className="mt-1 text-sm text-stone-500">
                Try clearing your search or broadening your price/rating filters.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {restaurants.map((rest) => (
                <RestaurantCard key={rest.restaurant_id} restaurant={rest} />
              ))}
            </div>
          )}
        </div>

        {/* Popular Dishes / Dish Search Results */}
        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-stone-900 flex items-center gap-2">
              <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
              {searchQuery || category !== 'all' || vegOnly || maxPrice
                ? 'Matching Dishes'
                : 'Trending Dishes'}
            </h2>
            <span className="text-xs font-semibold text-stone-500">{foods.length} dishes</span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {foods.slice(0, 8).map((food) => (
              <FoodCard key={food.food_id} food={food} showRestaurant />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
