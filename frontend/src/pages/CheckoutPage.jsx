import { CheckCircle2, CreditCard, MapPin, Plus, ShieldCheck, Smartphone, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PaymentModal from '../components/PaymentModal';
import VegBadge from '../components/VegBadge';
import { authAPI, orderAPI } from '../services/api';
import { useAuth } from '../services/AuthContext';
import { useCart } from '../services/CartContext';

const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI (GPay / PhonePe / Paytm)', icon: Smartphone },
  { id: 'Card', label: 'Credit / Debit Card', icon: CreditCard },
  { id: 'Net Banking', label: 'Net Banking', icon: ShieldCheck },
  { id: 'Cash on Delivery', label: 'Cash on Delivery (COD)', icon: Wallet },
];

export default function CheckoutPage() {
  const { user, refreshUser } = useAuth();
  const { cart, fetchCart, showToast, applyCoupon, removeCoupon } = useCart();
  const navigate = useNavigate();

  const addresses = user?.addresses || [];
  const [selectedAddressId, setSelectedAddressId] = useState(
    addresses.find((a) => a.is_default)?.address_id || addresses[0]?.address_id || ''
  );
  const [showNewAddr, setShowNewAddr] = useState(addresses.length === 0);
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    street: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '',
    landmark: '',
  });
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [pendingAddress, setPendingAddress] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      setSelectedAddressId(addresses.find((a) => a.is_default)?.address_id || addresses[0].address_id);
    }
  }, [addresses, selectedAddressId]);

  const handleSaveNewAddress = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await authAPI.addAddress({ ...newAddr, is_default: true });
      await refreshUser();
      setSelectedAddressId(res.data.address.address_id);
      setShowNewAddr(false);
      setNewAddr({ label: 'Home', street: '', city: 'Bengaluru', state: 'Karnataka', pincode: '', landmark: '' });
      showToast('Delivery address saved');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save address');
    }
  };

  const resolveChosenAddress = async () => {
    let chosenAddress = addresses.find((a) => a.address_id === selectedAddressId);
    if (!chosenAddress && showNewAddr && newAddr.street.trim() && newAddr.city.trim() && newAddr.pincode.trim()) {
      const res = await authAPI.addAddress({ ...newAddr, is_default: true });
      await refreshUser();
      chosenAddress = res.data.address;
      setSelectedAddressId(chosenAddress.address_id);
      setShowNewAddr(false);
    }
    return chosenAddress;
  };

  const submitOrder = async (chosenAddress, payPayload) => {
    setSubmitting(true);
    try {
      const res = await orderAPI.place({
        delivery_address: chosenAddress,
        payment_method: payPayload.payment_method,
        payment_details: payPayload.payment_details || {},
        pay_now: payPayload.pay_now,
      });
      await fetchCart();
      setPaymentModalOpen(false);
      showToast('Order placed! AWS SNS confirmation sent.');
      navigate(`/orders?highlight=${res.data.order.order_id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to place order');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    setError('');
    try {
      const chosenAddress = await resolveChosenAddress();
      if (!chosenAddress) {
        setError('Please select or fill in a delivery address first');
        return;
      }

      if (paymentMethod === 'Cash on Delivery') {
        await submitOrder(chosenAddress, {
          payment_method: 'Cash on Delivery',
          pay_now: false,
        });
      } else {
        setPendingAddress(chosenAddress);
        setPaymentModalOpen(true);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save delivery address');
    }
  };

  if (!cart.items || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-bold text-stone-900">Your cart is empty</h2>
        <p className="mt-2 text-sm text-stone-500">Add delicious dishes before checking out.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-5 rounded-xl bg-brand-500 px-6 py-2.5 text-sm font-bold text-white"
        >
          Browse Restaurants
        </button>
      </div>
    );
  }

  const bill = cart.bill || {};

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-2xl font-extrabold text-stone-900 sm:text-3xl">
        Checkout
      </h1>
      <p className="mt-1 text-sm text-stone-500">
        Ordering from <span className="font-bold text-stone-800">{cart.restaurant_name}</span>
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* Left Column: Address & Payment */}
        <div className="lg:col-span-7 space-y-6">
          {/* Delivery Address */}
          <div className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-stone-900">
                <MapPin className="h-5 w-5 text-brand-500" />
                1. Delivery Address
              </h2>
              <button
                type="button"
                onClick={() => setShowNewAddr((s) => !s)}
                className="flex items-center gap-1 rounded-xl border border-brand-200 px-3 py-1.5 text-xs font-bold text-brand-600 hover:bg-brand-50"
              >
                <Plus className="h-3.5 w-3.5" /> Add New
              </button>
            </div>

            {addresses.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const active = addr.address_id === selectedAddressId;
                  return (
                    <button
                      key={addr.address_id}
                      type="button"
                      onClick={() => setSelectedAddressId(addr.address_id)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-500/20'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-stone-900 px-2 py-0.5 text-[11px] font-bold text-white">
                          {addr.label}
                        </span>
                        {active && <CheckCircle2 className="h-4 w-4 text-brand-500" />}
                      </div>
                      <p className="mt-2 text-xs font-semibold text-stone-800">{addr.street}</p>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {addr.city}, {addr.state} - {addr.pincode}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {showNewAddr && (
              <form onSubmit={handleSaveNewAddress} className="mt-4 space-y-3 rounded-xl bg-stone-50 p-4">
                <p className="text-xs font-bold text-stone-700">New Delivery Address</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    placeholder="Label (Home, Work, Hostel)"
                    value={newAddr.label}
                    onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder="Pincode (e.g. 560038)"
                    value={newAddr.pincode}
                    onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <input
                  required
                  placeholder="House/Flat No, Street, Area"
                  value={newAddr.street}
                  onChange={(e) => setNewAddr({ ...newAddr, street: e.target.value })}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    placeholder="City"
                    value={newAddr.city}
                    onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    placeholder="Landmark (Optional)"
                    value={newAddr.landmark}
                    onChange={(e) => setNewAddr({ ...newAddr, landmark: e.target.value })}
                    className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
                >
                  Save & Select Address
                </button>
              </form>
            )}
          </div>

          {/* Payment Method */}
          <div className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-stone-900">
              <CreditCard className="h-5 w-5 text-brand-500" />
              2. Payment Method
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-500/20'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${active ? 'text-brand-600' : 'text-stone-400'}`} />
                    <span className="text-xs font-bold text-stone-800">{pm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Order & Bill Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-stone-100 bg-white p-6 shadow-card space-y-4">
            <h2 className="font-display text-lg font-bold text-stone-900">Order Summary</h2>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {cart.items.map((item) => (
                <div key={item.food_id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <VegBadge isVeg={item.is_veg} />
                    <span className="truncate font-semibold text-stone-800">
                      {item.name} × {item.quantity}
                    </span>
                  </div>
                  <span className="font-bold text-stone-900">
                    ₹{(item.price * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            {/* Coupon */}
            <div className="flex gap-2 border-t border-stone-100 pt-3">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Coupon code (WELCOME50)"
                className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs uppercase focus:border-brand-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!couponCode.trim()) return;
                  const res = await applyCoupon(couponCode.trim());
                  if (res?.ok) setCouponCode('');
                }}
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white"
              >
                Apply
              </button>
              {bill.coupon_code && (
                <button
                  type="button"
                  onClick={removeCoupon}
                  className="rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-600"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="space-y-2 border-t border-stone-100 pt-3 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-semibold text-stone-900">
                  ₹{Number(bill.subtotal || 0).toFixed(2)}
                </span>
              </div>
              {Number(bill.discount_amount || 0) > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Discount ({bill.coupon_code})</span>
                  <span>-₹{Number(bill.discount_amount).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-stone-600">
                <span>Delivery Charges</span>
                <span className="font-semibold text-stone-900">
                  {Number(bill.delivery_fee || 0) === 0
                    ? 'FREE'
                    : `₹${Number(bill.delivery_fee).toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Taxes & Charges (5%)</span>
                <span className="font-semibold text-stone-900">
                  ₹{Number(bill.tax_amount || 0).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-2.5 text-base font-extrabold text-stone-900">
                <span>Grand Total</span>
                <span>₹{Number(bill.total_amount || 0).toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceOrder}
              className="w-full rounded-xl bg-gradient-to-r from-brand-500 to-crimson-500 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:opacity-95 disabled:opacity-60"
            >
              {submitting
                ? 'Placing Order...'
                : paymentMethod === 'Cash on Delivery'
                  ? `Place COD Order • ₹${Number(bill.total_amount || 0).toFixed(2)}`
                  : `Proceed to ${paymentMethod} Payment • ₹${Number(bill.total_amount || 0).toFixed(2)}`}
            </button>
          </div>
        </div>
      </div>

      <PaymentModal
        open={paymentModalOpen}
        amount={bill.total_amount}
        initialMethod={paymentMethod}
        onClose={() => setPaymentModalOpen(false)}
        onConfirm={async ({ payment_method, payment_details }) => {
          if (!pendingAddress) return;
          await submitOrder(pendingAddress, {
            payment_method,
            payment_details,
            pay_now: true,
          });
        }}
      />
    </div>
  );
}
