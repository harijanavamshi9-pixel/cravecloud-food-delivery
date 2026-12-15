import {
  BarChart3,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Edit3,
  Plus,
  Store,
  Trash2,
  Upload,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import FoodImage from '../components/FoodImage';
import VegBadge from '../components/VegBadge';
import { foodAPI, orderAPI, restaurantAPI } from '../services/api';
import { useCart } from '../services/CartContext';

const SIDEBAR_TABS = [
  { id: 'overview', label: 'Analytics & Sales', icon: BarChart3 },
  { id: 'orders', label: 'Live Orders', icon: ClipboardList },
  { id: 'menu', label: 'Menu & Prices', icon: Utensils },
  { id: 'profile', label: 'Restaurant Profile', icon: Store },
];

export default function RestaurantDashboard() {
  const { showToast } = useCart();

  const [activeTab, setActiveTab] = useState('overview');
  const [restaurants, setRestaurants] = useState([]);
  const [selectedRestId, setSelectedRestId] = useState('');
  const [orders, setOrders] = useState([]);
  const [orderFilter, setOrderFilter] = useState('pending');
  const [menu, setMenu] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  // Add / Edit Dish Modal
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [dishForm, setDishForm] = useState({
    name: '',
    description: '',
    category: 'North Indian',
    price: '',
    original_price: '',
    preparation_time: 15,
    is_veg: true,
    is_available: true,
    image_url: '',
  });
  const [uploadingImage, setUploadingImage] = useState(false);

  // Restaurant profile edit form
  const [profileForm, setProfileForm] = useState(null);

  const selectedRestaurant = restaurants.find((r) => r.restaurant_id === selectedRestId) || restaurants[0];

  const loadAll = async (restIdOverride) => {
    try {
      const restRes = await restaurantAPI.ownerRestaurants();
      const myRests = restRes.data.restaurants || [];
      setRestaurants(myRests);

      const activeId = restIdOverride || selectedRestId || myRests[0]?.restaurant_id || '';
      if (activeId && activeId !== selectedRestId) {
        setSelectedRestId(activeId);
      }

      const activeRest = myRests.find((r) => r.restaurant_id === activeId) || myRests[0];
      if (activeRest) {
        setProfileForm({
          name: activeRest.name || '',
          description: activeRest.description || '',
          cuisine_types: (activeRest.cuisine_types || []).join(', '),
          address: activeRest.address || '',
          city: activeRest.city || '',
          area: activeRest.area || '',
          phone: activeRest.phone || '',
          delivery_fee: activeRest.delivery_fee ?? 35,
          min_order: activeRest.min_order ?? 149,
          avg_delivery_time: activeRest.avg_delivery_time || '25-35 mins',
          is_open: activeRest.is_open !== false,
        });
      }

      const [ordersRes, foodsRes, analyticsRes] = await Promise.all([
        orderAPI.list(),
        activeId ? foodAPI.list({ restaurant_id: activeId, available_only: 'false' }) : Promise.resolve({ data: { foods: [] } }),
        restaurantAPI.analytics(activeId ? { restaurant_id: activeId } : {}),
      ]);

      setOrders(ordersRes.data.orders || []);
      setMenu(foodsRes.data.foods || []);
      setAnalytics(analyticsRes.data);
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to load dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [selectedRestId]);

  const handleOrderTransition = async (orderId, status) => {
    try {
      await orderAPI.updateStatus(orderId, { status });
      showToast(`Order marked as ${status.replace(/_/g, ' ')} (AWS SNS sent)`);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.error || 'Status update failed', 'error');
    }
  };

  const openAddDishModal = () => {
    setEditingDish(null);
    setDishForm({
      name: '',
      description: '',
      category: 'North Indian',
      price: '',
      original_price: '',
      preparation_time: 15,
      is_veg: true,
      is_available: true,
      image_url: '',
    });
    setDishModalOpen(true);
  };

  const openEditDishModal = (dish) => {
    setEditingDish(dish);
    setDishForm({
      name: dish.name,
      description: dish.description || '',
      category: dish.category || 'North Indian',
      price: dish.price,
      original_price: dish.original_price || dish.price,
      preparation_time: dish.preparation_time || 15,
      is_veg: Boolean(dish.is_veg),
      is_available: dish.is_available !== false,
      image_url: dish.image_url || '',
    });
    setDishModalOpen(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const res = await foodAPI.uploadImage(file);
      setDishForm((prev) => ({ ...prev, image_url: res.data.image_url }));
      showToast('Food image uploaded!');
    } catch (err) {
      showToast(err.response?.data?.error || 'Image upload failed', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveDish = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...dishForm,
        price: Number(dishForm.price),
        original_price: Number(dishForm.original_price || dishForm.price),
        preparation_time: Number(dishForm.preparation_time || 15),
        restaurant_id: selectedRestaurant.restaurant_id,
      };
      if (editingDish) {
        await foodAPI.update(editingDish.food_id, payload);
        showToast('Dish updated!');
      } else {
        await foodAPI.create(payload);
        showToast('New dish added to menu!');
      }
      setDishModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not save dish', 'error');
    }
  };

  const handleToggleAvailability = async (dish) => {
    try {
      await foodAPI.update(dish.food_id, { is_available: !dish.is_available });
      showToast(`${dish.name} is now ${!dish.is_available ? 'available' : 'unavailable'}`);
      loadAll();
    } catch {
      showToast('Could not toggle availability', 'error');
    }
  };

  const handleDeleteDish = async (foodId) => {
    if (!window.confirm('Delete this dish from your menu?')) return;
    try {
      await foodAPI.remove(foodId);
      showToast('Dish deleted');
      loadAll();
    } catch {
      showToast('Could not delete dish', 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!selectedRestaurant) return;
    try {
      await restaurantAPI.update(selectedRestaurant.restaurant_id, profileForm);
      showToast('Restaurant profile updated!');
      loadAll();
    } catch (err) {
      showToast(err.response?.data?.error || 'Update failed', 'error');
    }
  };

  const restOrders = orders.filter(
    (o) => !selectedRestaurant || o.restaurant_id === selectedRestaurant.restaurant_id
  );
  const filteredOrders = restOrders.filter((o) => {
    if (orderFilter === 'pending') {
      return ['placed', 'accepted', 'preparing', 'ready_for_pickup'].includes(o.order_status);
    }
    if (orderFilter === 'completed') {
      return ['delivered', 'cancelled', 'rejected', 'out_for_delivery'].includes(o.order_status);
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-500" />
      </div>
    );
  }

  const summary = analytics?.summary || {};
  const maxDailyRev = Math.max(1, ...(analytics?.daily_revenue || []).map((d) => d.revenue));

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 space-y-4 lg:w-64">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
            Active Kitchen
          </p>
          {restaurants.length > 1 ? (
            <select
              value={selectedRestId}
              onChange={(e) => setSelectedRestId(e.target.value)}
              className="mt-2 w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm font-bold text-stone-900 focus:border-brand-500 focus:outline-none"
            >
              {restaurants.map((r) => (
                <option key={r.restaurant_id} value={r.restaurant_id}>
                  {r.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="mt-1 font-display text-lg font-bold text-stone-900">
              {selectedRestaurant?.name || 'My Restaurant'}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-stone-500">Store Status</span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${
                selectedRestaurant?.is_open !== false
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {selectedRestaurant?.is_open !== false ? 'Open' : 'Closed'}
            </span>
          </div>
        </div>

        <nav className="flex flex-row gap-1.5 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-card lg:flex-col">
          {SIDEBAR_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                  active
                    ? 'bg-brand-500 text-white shadow'
                    : 'text-stone-600 hover:bg-stone-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 space-y-6">
        {activeTab === 'overview' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Total Revenue', value: `₹${Number(summary.total_revenue || 0).toFixed(0)}`, color: 'text-emerald-600' },
                { label: 'Total Orders', value: summary.total_orders || 0, color: 'text-stone-900' },
                { label: 'Pending Kitchen Orders', value: summary.pending_orders || 0, color: 'text-brand-600' },
                { label: 'Average Rating', value: `${summary.avg_rating || 4.5} ★`, color: 'text-amber-500' },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-2xl border border-stone-100 bg-white p-5 shadow-card">
                  <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                    {kpi.label}
                  </p>
                  <p className={`mt-2 font-display text-2xl font-extrabold ${kpi.color}`}>
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Daily Revenue Chart */}
              <div className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card">
                <h3 className="font-display text-lg font-bold text-stone-900">
                  Sales Revenue Trend
                </h3>
                {analytics?.daily_revenue?.length > 0 ? (
                  <div className="mt-5 space-y-3">
                    {analytics.daily_revenue.map((day) => (
                      <div key={day.date} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-stone-600">{day.date}</span>
                          <span className="text-stone-900">₹{day.revenue.toFixed(0)}</span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-stone-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-brand-500 to-crimson-500"
                            style={{ width: `${Math.round((day.revenue / maxDailyRev) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-stone-500">No sales data recorded yet.</p>
                )}
              </div>

              {/* Top Selling Dishes */}
              <div className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card">
                <h3 className="font-display text-lg font-bold text-stone-900">
                  Top Selling Dishes
                </h3>
                {analytics?.top_items?.length > 0 ? (
                  <div className="mt-4 space-y-3">
                    {analytics.top_items.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-bold text-stone-900">{item.name}</p>
                          <p className="text-xs text-stone-500">{item.quantity} orders sold</p>
                        </div>
                        <span className="font-extrabold text-emerald-600">
                          ₹{item.revenue.toFixed(0)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-stone-500">No item sales yet.</p>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold text-stone-900">
                Customer Orders
              </h2>
              <div className="flex gap-2">
                {['pending', 'completed', 'all'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setOrderFilter(f)}
                    className={`rounded-xl px-4 py-2 text-xs font-bold capitalize ${
                      orderFilter === f
                        ? 'bg-stone-900 text-white'
                        : 'border border-stone-200 bg-white text-stone-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                No {orderFilter} orders for {selectedRestaurant?.name}.
              </div>
            ) : (
              filteredOrders.map((order) => (
                <div
                  key={order.order_id}
                  className="rounded-2xl border border-stone-100 bg-white p-5 shadow-card space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-bold text-stone-900">
                          Order #{order.order_id.slice(-6).toUpperCase()}
                        </span>
                        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold uppercase text-brand-700">
                          {order.order_status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-500">
                        Customer: <strong className="text-stone-800">{order.customer_name}</strong> ({order.customer_phone})
                      </p>
                      <p className="text-xs text-stone-500">
                        Address: {order.delivery_address?.street}, {order.delivery_address?.city}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-extrabold text-stone-900">
                        ₹{Number(order.total_amount).toFixed(2)}
                      </p>
                      <p className="text-xs font-semibold text-stone-500">
                        {order.payment_method} ({order.payment_status})
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {order.items.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-800"
                      >
                        <VegBadge isVeg={item.is_veg} />
                        {item.name} × {item.quantity}
                      </span>
                    ))}
                  </div>

                  {/* Owner Action Buttons */}
                  <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
                    {order.order_status === 'placed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOrderTransition(order.order_id, 'accepted')}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Accept Order
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOrderTransition(order.order_id, 'rejected')}
                          className="flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                        >
                          <XCircle className="h-4 w-4" /> Reject
                        </button>
                      </>
                    )}
                    {order.order_status === 'accepted' && (
                      <button
                        type="button"
                        onClick={() => handleOrderTransition(order.order_id, 'preparing')}
                        className="flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600"
                      >
                        <ChefHat className="h-4 w-4" /> Start Preparing
                      </button>
                    )}
                    {order.order_status === 'preparing' && (
                      <button
                        type="button"
                        onClick={() => handleOrderTransition(order.order_id, 'ready_for_pickup')}
                        className="flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Mark Ready for Pickup
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-stone-900">
                  Menu Management ({menu.length} Items)
                </h2>
                <p className="text-xs text-stone-500">
                  Add dishes, upload food photos, update prices, and toggle live availability.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddDishModal}
                className="flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-brand-600"
              >
                <Plus className="h-4 w-4" /> Add Food Item
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {menu.map((dish) => (
                <div
                  key={dish.food_id}
                  className="flex gap-4 rounded-2xl border border-stone-100 bg-white p-4 shadow-card"
                >
                  <FoodImage
                    src={dish.image_url}
                    alt={dish.name}
                    className="h-24 w-24 shrink-0 rounded-xl object-cover"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <VegBadge isVeg={dish.is_veg} />
                        <h4 className="truncate font-display text-sm font-bold text-stone-900">
                          {dish.name}
                        </h4>
                      </div>
                      <span className="shrink-0 font-bold text-stone-900">₹{dish.price}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-stone-500">{dish.description}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleAvailability(dish)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          dish.is_available !== false
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-stone-100 text-stone-500'
                        }`}
                      >
                        {dish.is_available !== false ? '● Available' : '○ Unavailable'}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditDishModal(dish)}
                          className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50"
                          title="Edit Dish"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDish(dish.food_id)}
                          className="rounded-lg border border-red-100 p-1.5 text-red-500 hover:bg-red-50"
                          title="Delete Dish"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'profile' && profileForm && (
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-stone-900">
                Restaurant Profile & Settings
              </h2>
              <label className="flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileForm.is_open}
                  onChange={(e) => setProfileForm({ ...profileForm, is_open: e.target.checked })}
                  className="h-4 w-4 accent-emerald-600"
                />
                Accepting Orders (Open)
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-stone-600">Restaurant Name</label>
                <input
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">Cuisines (comma separated)</label>
                <input
                  value={profileForm.cuisine_types}
                  onChange={(e) => setProfileForm({ ...profileForm, cuisine_types: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-stone-600">Description</label>
              <textarea
                rows={2}
                value={profileForm.description}
                onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-bold text-stone-600">Area</label>
                <input
                  value={profileForm.area}
                  onChange={(e) => setProfileForm({ ...profileForm, area: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">City</label>
                <input
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">Phone</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-bold text-stone-600">Delivery Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={profileForm.delivery_fee}
                  onChange={(e) => setProfileForm({ ...profileForm, delivery_fee: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">Min Order (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={profileForm.min_order}
                  onChange={(e) => setProfileForm({ ...profileForm, min_order: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">Avg Delivery Time</label>
                <input
                  value={profileForm.avg_delivery_time}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, avg_delivery_time: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-brand-500 px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-600"
            >
              Save Restaurant Settings
            </button>
          </form>
        )}
      </main>

      {/* Add/Edit Dish Modal */}
      {dishModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-stone-900">
                {editingDish ? 'Edit Dish' : 'Add New Dish'}
              </h3>
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDish} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-stone-600">Dish Name</label>
                  <input
                    required
                    value={dishForm.name}
                    onChange={(e) => setDishForm({ ...dishForm, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-600">Category</label>
                  <select
                    value={dishForm.category}
                    onChange={(e) => setDishForm({ ...dishForm, category: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  >
                    {['Biryani', 'North Indian', 'Burgers', 'Pizza', 'Asian', 'Healthy', 'Desserts', 'Beverages'].map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-stone-600">Description</label>
                <textarea
                  rows={2}
                  value={dishForm.description}
                  onChange={(e) => setDishForm({ ...dishForm, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-bold text-stone-600">Price (₹)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={dishForm.price}
                    onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-600">Original Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={dishForm.original_price}
                    onChange={(e) => setDishForm({ ...dishForm, original_price: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-600">Prep Time (mins)</label>
                  <input
                    type="number"
                    min={1}
                    value={dishForm.preparation_time}
                    onChange={(e) => setDishForm({ ...dishForm, preparation_time: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-stone-600">Food Image (Upload or URL)</label>
                <div className="mt-1 flex gap-2">
                  <input
                    value={dishForm.image_url}
                    onChange={(e) => setDishForm({ ...dishForm, image_url: e.target.value })}
                    placeholder="https://... or upload a file"
                    className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs"
                  />
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-stone-900 px-3 py-2 text-xs font-bold text-white hover:bg-stone-800">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingImage ? 'Uploading...' : 'Upload'}
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1 text-xs font-bold text-stone-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dishForm.is_veg}
                    onChange={(e) => setDishForm({ ...dishForm, is_veg: e.target.checked })}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Vegetarian Dish
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dishForm.is_available}
                    onChange={(e) => setDishForm({ ...dishForm, is_available: e.target.checked })}
                    className="h-4 w-4 accent-brand-500"
                  />
                  Available Now
                </label>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600"
              >
                {editingDish ? 'Update Food Item' : 'Create Food Item'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
