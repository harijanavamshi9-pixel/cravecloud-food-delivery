import { FastForward, MapPin, Navigation, RefreshCw, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import OrderTimeline from '../components/OrderTimeline';
import PaymentModal from '../components/PaymentModal';
import VegBadge from '../components/VegBadge';
import { orderAPI, reviewAPI } from '../services/api';
import { useCart } from '../services/CartContext';

export default function OrdersPage() {
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const { showToast } = useCart();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');

  // Live tracker & payment modals
  const [trackingOrderId, setTrackingOrderId] = useState(highlightId || null);
  const [payingOrder, setPayingOrder] = useState(null);
  const [simulating, setSimulating] = useState(false);

  // Review modal state
  const [reviewOrder, setReviewOrder] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadOrders = async () => {
    try {
      const res = await orderAPI.list();
      setOrders(res.data.orders || []);
    } catch {
      showToast('Failed to load orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (highlightId) {
      setTrackingOrderId(highlightId);
    }
  }, [highlightId]);

  const handleCancel = async (orderId) => {
    const reason = window.prompt('Optional cancellation reason:', 'Changed my mind');
    if (reason === null) return;
    try {
      await orderAPI.cancel(orderId, reason || 'Cancelled by customer');
      showToast('Order cancelled');
      loadOrders();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not cancel order', 'error');
    }
  };

  const handleSimulateNext = async (orderId) => {
    setSimulating(true);
    try {
      const res = await orderAPI.simulateNext(orderId);
      const nextStatus = res.data.order?.order_status?.replace(/_/g, ' ');
      showToast(`Order updated to ${nextStatus} (AWS SNS notification sent)`);
      await loadOrders();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not advance order step', 'error');
    } finally {
      setSimulating(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewOrder) return;
    setSubmittingReview(true);
    try {
      await reviewAPI.create({
        order_id: reviewOrder.order_id,
        rating,
        comment,
      });
      showToast('Thanks for your review!');
      setReviewOrder(null);
      setComment('');
      loadOrders();
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const filtered = orders.filter((o) => {
    if (tab === 'active') {
      return ['placed', 'accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(
        o.order_status
      );
    }
    if (tab === 'past') {
      return ['delivered', 'cancelled', 'rejected'].includes(o.order_status);
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-stone-900 sm:text-3xl">
            My Orders & Live Tracking
          </h1>
          <p className="text-sm text-stone-500">
            Auto-refreshes every 10 seconds with real-time kitchen & delivery updates.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="flex gap-2">
        {[
          { id: 'all', label: `All (${orders.length})` },
          { id: 'active', label: 'Active Orders' },
          { id: 'past', label: 'Past Orders' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === t.id
                ? 'bg-stone-900 text-white'
                : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-48 animate-pulse rounded-2xl bg-stone-200/70" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          No orders in this tab yet.
        </div>
      ) : (
        <div className="space-y-5">
          {filtered.map((order) => {
            const canCancel = ['placed', 'accepted'].includes(order.order_status);
            const isHighlighted = highlightId === order.order_id;
            return (
              <div
                key={order.order_id}
                className={`rounded-2xl border bg-white p-6 shadow-card transition ${
                  isHighlighted ? 'border-brand-400 ring-2 ring-brand-500/20' : 'border-stone-100'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-bold text-stone-900">
                        {order.restaurant_name}
                      </h3>
                      <span className="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-600">
                        #{order.order_id.slice(-6).toUpperCase()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      Placed on {new Date(order.created_at).toLocaleString()} •{' '}
                      {order.payment_method}
                      {order.payment_details?.upi_id ? ` (${order.payment_details.upi_id})` : ''} (
                      {(order.payment_status || 'pending').toUpperCase()})
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-extrabold text-stone-900">
                      ₹{Number(order.total_amount).toFixed(2)}
                    </p>
                    <div className="mt-1 flex flex-wrap justify-end gap-2">
                      {!['delivered', 'cancelled', 'rejected'].includes(order.order_status) && (
                        <button
                          type="button"
                          onClick={() => setTrackingOrderId(order.order_id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-500 px-3 py-1 text-xs font-bold text-white hover:bg-brand-600"
                        >
                          <Navigation className="h-3 w-3" /> Track Live
                        </button>
                      )}
                      {order.payment_status === 'pending' &&
                        !['cancelled', 'rejected'].includes(order.order_status) && (
                          <button
                            type="button"
                            onClick={() => setPayingOrder(order)}
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            Pay via UPI / Card
                          </button>
                        )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancel(order.order_id)}
                          className="rounded-lg border border-red-200 px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50"
                        >
                          Cancel Order
                        </button>
                      )}
                      {order.order_status === 'delivered' && !order.is_reviewed && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewOrder(order);
                            setRating(5);
                          }}
                          className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-white hover:bg-amber-600"
                        >
                          ★ Rate & Review
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="my-4 flex flex-wrap gap-2">
                  {order.items.map((item, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700"
                    >
                      <VegBadge isVeg={item.is_veg} />
                      {item.name} × {item.quantity}
                    </span>
                  ))}
                </div>

                {order.delivery_partner_name && (
                  <p className="mb-3 text-xs font-semibold text-emerald-700">
                    🛵 Delivery Partner: {order.delivery_partner_name} ({order.delivery_partner_phone})
                  </p>
                )}

                <OrderTimeline order={order} />
              </div>
            );
          })}
        </div>
      )}

      {/* Live Order Tracker Modal */}
      {(() => {
        const trackedOrder = orders.find((o) => o.order_id === trackingOrderId);
        if (!trackedOrder) return null;
        const isActive = !['delivered', 'cancelled', 'rejected'].includes(trackedOrder.order_status);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl animate-slide-up space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
                <div>
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-brand-700">
                    Live Order Tracker • #{trackedOrder.order_id.slice(-6).toUpperCase()}
                  </span>
                  <h3 className="mt-1 font-display text-xl font-extrabold text-stone-900">
                    {trackedOrder.restaurant_name}
                  </h3>
                  <p className="text-xs text-stone-500">
                    {trackedOrder.payment_method}
                    {trackedOrder.payment_details?.upi_id ? ` (${trackedOrder.payment_details.upi_id})` : ''} •{' '}
                    {(trackedOrder.payment_status || 'pending').toUpperCase()}
                    {trackedOrder.transaction_id ? ` • Txn ${trackedOrder.transaction_id}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTrackingOrderId(null)}
                  className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <OrderTimeline order={trackedOrder} />

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl bg-stone-50 p-3.5">
                  <p className="font-bold uppercase tracking-wider text-stone-400">Delivery Address</p>
                  <p className="mt-1 flex items-start gap-1.5 font-semibold text-stone-800">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-500 mt-0.5" />
                    <span>
                      {trackedOrder.delivery_address?.street}, {trackedOrder.delivery_address?.city} -{' '}
                      {trackedOrder.delivery_address?.pincode}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 p-3.5">
                  <p className="font-bold uppercase tracking-wider text-stone-400">Delivery Partner</p>
                  <p className="mt-1 font-semibold text-stone-800">
                    {trackedOrder.delivery_partner_name
                      ? `🛵 ${trackedOrder.delivery_partner_name} (${trackedOrder.delivery_partner_phone})`
                      : 'Assigning nearest delivery partner...'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
                <span className="text-xs text-stone-500">
                  Total Paid: <strong className="text-stone-900">₹{Number(trackedOrder.total_amount).toFixed(2)}</strong>
                </span>
                <div className="flex flex-wrap gap-2">
                  {isActive && (
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => handleSimulateNext(trackedOrder.order_id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-60"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      {simulating ? 'Updating...' : 'Simulate Next Delivery Step'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTrackingOrderId(null)}
                    className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* UPI / Card / NetBanking Payment Modal for Pending Orders */}
      <PaymentModal
        open={Boolean(payingOrder)}
        amount={payingOrder?.total_amount}
        initialMethod="UPI"
        onClose={() => setPayingOrder(null)}
        onConfirm={async ({ payment_method, payment_details }) => {
          if (!payingOrder) return;
          await orderAPI.pay(payingOrder.order_id, { payment_method, payment_details });
          showToast(`Paid via ${payment_method}!`);
          setPayingOrder(null);
          await loadOrders();
        }}
      />

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-stone-900">
                Rate {reviewOrder.restaurant_name}
              </h3>
              <button
                type="button"
                onClick={() => setReviewOrder(null)}
                className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <p className="text-xs font-bold text-stone-600">Your Rating</p>
                <div className="mt-2 flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1"
                    >
                      <Star
                        className={`h-7 w-7 ${
                          star <= rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600">
                  Review Comment
                </label>
                <textarea
                  rows={3}
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="How was the taste, packaging, and delivery speed?"
                  className="mt-1.5 w-full rounded-xl border border-stone-200 p-3 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full rounded-xl bg-brand-500 py-2.5 text-sm font-bold text-white hover:bg-brand-600"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
