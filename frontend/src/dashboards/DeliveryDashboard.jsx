import {
  Bike,
  CheckCircle2,
  Clock,
  IndianRupee,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { deliveryAPI } from '../services/api';
import { useCart } from '../services/CartContext';

const TABS = [
  { id: 'available', label: 'Available Requests', icon: Navigation },
  { id: 'active', label: 'Active Delivery', icon: Truck },
  { id: 'history', label: 'Delivery History', icon: Clock },
  { id: 'earnings', label: 'Earnings Dashboard', icon: IndianRupee },
];

export default function DeliveryDashboard() {
  const { showToast } = useCart();

  const [activeTab, setActiveTab] = useState('available');
  const [partner, setPartner] = useState(null);
  const [available, setAvailable] = useState([]);
  const [activeOrders, setActiveOrders] = useState([]);
  const [history, setHistory] = useState([]);
  const [earnings, setEarnings] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const [profRes, availRes, actRes, histRes, earnRes] = await Promise.all([
        deliveryAPI.profile(),
        deliveryAPI.available(),
        deliveryAPI.active(),
        deliveryAPI.history(),
        deliveryAPI.earnings(),
      ]);
      setPartner(profRes.data.partner);
      setAvailable(availRes.data.orders || []);
      setActiveOrders(actRes.data.orders || []);
      setHistory(histRes.data.orders || []);
      setEarnings(earnRes.data);
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not load delivery dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(loadDashboard, 12000);
    return () => clearInterval(timer);
  }, []);

  const handleToggleOnline = async () => {
    if (!partner) return;
    try {
      const res = await deliveryAPI.updateAvailability({ is_available: !partner.is_available });
      setPartner(res.data.partner);
      showToast(
        res.data.partner.is_available ? 'You are now Online for deliveries' : 'You are now Offline'
      );
    } catch {
      showToast('Failed to update availability', 'error');
    }
  };

  const handleAcceptRequest = async (orderId) => {
    try {
      await deliveryAPI.acceptOrder(orderId);
      showToast('Delivery request accepted!');
      setActiveTab('active');
      loadDashboard();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not accept delivery', 'error');
    }
  };

  const handleDeliveryStatus = async (orderId, status) => {
    try {
      await deliveryAPI.updateStatus(orderId, status);
      showToast(
        status === 'delivered'
          ? 'Order delivered! Payout added to your earnings.'
          : 'Marked Out for Delivery (AWS SNS sent)'
      );
      loadDashboard();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update delivery status', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
      </div>
    );
  }

  const summary = earnings?.summary || {};

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 space-y-4 lg:w-64">
        <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-card">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Bike className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold text-stone-900">
                {partner?.name}
              </p>
              <p className="text-xs text-stone-500">
                {partner?.vehicle_type} • {partner?.vehicle_number}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleOnline}
            className={`mt-4 w-full rounded-xl py-2 text-xs font-extrabold transition ${
              partner?.is_available
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
            }`}
          >
            {partner?.is_available ? '● ONLINE — Receiving Orders' : '○ OFFLINE — Go Online'}
          </button>
        </div>

        <nav className="flex flex-row gap-1.5 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-card lg:flex-col">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badgeCount =
              tab.id === 'available'
                ? available.length
                : tab.id === 'active'
                  ? activeOrders.length
                  : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-stone-600 hover:bg-stone-50'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      active ? 'bg-white text-emerald-700' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 space-y-6">
        {activeTab === 'available' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Available Delivery Requests ({available.length})
            </h2>

            {available.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                No unassigned pickup requests right now. Stay online — new orders appear automatically!
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {available.map((order) => (
                  <div
                    key={order.order_id}
                    className="rounded-2xl border border-stone-100 bg-white p-5 shadow-card space-y-4"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                          Earn ₹{Number(order.delivery_payout || 45).toFixed(0)}
                        </span>
                        <h3 className="mt-2 font-display text-lg font-bold text-stone-900">
                          {order.restaurant_name}
                        </h3>
                        <p className="text-xs text-stone-500">
                          Status: <strong className="uppercase">{order.order_status.replace(/_/g, ' ')}</strong>
                        </p>
                      </div>
                      <span className="text-xs font-bold text-stone-400">
                        #{order.order_id.slice(-6).toUpperCase()}
                      </span>
                    </div>

                    <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-xs">
                      <p className="flex items-start gap-2 text-stone-700">
                        <PackageCheck className="h-4 w-4 shrink-0 text-brand-500" />
                        <span>
                          <strong>Pickup:</strong> {order.restaurant_address}
                        </span>
                      </p>
                      <p className="flex items-start gap-2 text-stone-700">
                        <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>
                          <strong>Drop:</strong> {order.delivery_address?.street},{' '}
                          {order.delivery_address?.city}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAcceptRequest(order.order_id)}
                      className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-700"
                    >
                      Accept Delivery Request
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'active' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Active Deliveries ({activeOrders.length})
            </h2>

            {activeOrders.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                You have no active deliveries. Check &quot;Available Requests&quot; to accept an order!
              </div>
            ) : (
              activeOrders.map((order) => (
                <div
                  key={order.order_id}
                  className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-card space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
                    <div>
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold uppercase text-brand-700">
                        {order.order_status.replace(/_/g, ' ')}
                      </span>
                      <h3 className="mt-2 font-display text-xl font-bold text-stone-900">
                        {order.restaurant_name} → {order.customer_name}
                      </h3>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-extrabold text-emerald-600">
                        Payout: ₹{Number(order.delivery_payout || 45).toFixed(0)}
                      </p>
                      <p className="text-xs text-stone-500">
                        Order Total: ₹{Number(order.total_amount).toFixed(2)} ({order.payment_status})
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl bg-stone-50 p-4 text-xs space-y-1.5">
                      <p className="font-bold uppercase tracking-wider text-stone-400">
                        Pickup Restaurant
                      </p>
                      <p className="font-bold text-stone-900">{order.restaurant_name}</p>
                      <p className="text-stone-600">{order.restaurant_address}</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 p-4 text-xs space-y-1.5">
                      <p className="font-bold uppercase tracking-wider text-emerald-700">
                        Customer Drop Address
                      </p>
                      <p className="font-bold text-stone-900">{order.customer_name}</p>
                      <p className="text-stone-700">
                        {order.delivery_address?.street}, {order.delivery_address?.city} -{' '}
                        {order.delivery_address?.pincode}
                      </p>
                      {order.customer_phone && (
                        <p className="flex items-center gap-1 font-semibold text-emerald-700">
                          <Phone className="h-3.5 w-3.5" /> {order.customer_phone}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2">
                    {['ready_for_pickup', 'preparing', 'accepted'].includes(order.order_status) && (
                      <button
                        type="button"
                        onClick={() => handleDeliveryStatus(order.order_id, 'out_for_delivery')}
                        className="flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-brand-600"
                      >
                        <Truck className="h-4 w-4" /> Confirm Pickup & Mark Out for Delivery
                      </button>
                    )}

                    {order.order_status === 'out_for_delivery' && (
                      <button
                        type="button"
                        onClick={() => handleDeliveryStatus(order.order_id, 'delivered')}
                        className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Mark Order as Delivered
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Completed Deliveries ({history.length})
            </h2>
            {history.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
                No completed deliveries yet.
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((order) => (
                  <div
                    key={order.order_id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-stone-100 bg-white p-4 shadow-card"
                  >
                    <div>
                      <p className="font-display text-base font-bold text-stone-900">
                        {order.restaurant_name} → {order.customer_name}
                      </p>
                      <p className="text-xs text-stone-500">
                        Delivered on {new Date(order.updated_at).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-extrabold text-emerald-700">
                      +₹{Number(order.delivery_payout || 45).toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'earnings' && (
          <div className="space-y-6">
            <h2 className="font-display text-2xl font-bold text-stone-900">
              Earnings Dashboard
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Total Earnings', value: `₹${Number(summary.total_earnings || 0).toFixed(0)}`, color: 'text-emerald-600' },
                { label: "Today's Earnings", value: `₹${Number(summary.today_earnings || 0).toFixed(0)}`, color: 'text-brand-600' },
                { label: 'Total Deliveries', value: summary.total_deliveries || 0, color: 'text-stone-900' },
                { label: 'Partner Rating', value: `${summary.rating || 5.0} ★`, color: 'text-amber-500' },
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

            <div className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card">
              <h3 className="font-display text-lg font-bold text-stone-900">
                Recent Delivery Payouts
              </h3>
              {earnings?.payouts?.length > 0 ? (
                <div className="mt-4 space-y-2.5">
                  {earnings.payouts.map((p) => (
                    <div
                      key={p.order_id}
                      className="flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-bold text-stone-900">
                          {p.restaurant_name} (#{p.order_id.slice(-6).toUpperCase()})
                        </p>
                        <p className="text-xs text-stone-500">
                          {p.area} • {new Date(p.delivered_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="font-extrabold text-emerald-600">
                        +₹{Number(p.payout).toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-stone-500">Complete a delivery to see payouts here.</p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
