import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../services/CartContext';
import FoodImage from './FoodImage';
import VegBadge from './VegBadge';

export default function CartDrawer() {
  const {
    cart,
    drawerOpen,
    setDrawerOpen,
    updateQuantity,
    removeItem,
    applyCoupon,
    removeCoupon,
    clearCart,
    conflictPrompt,
    setConflictPrompt,
    confirmReplaceCart,
  } = useCart();
  const [couponInput, setCouponInput] = useState('');
  const navigate = useNavigate();

  const items = cart.items || [];
  const bill = cart.bill || {};

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    const res = await applyCoupon(couponInput.trim());
    if (res?.ok) setCouponInput('');
  };

  return (
    <>
      {/* Different Restaurant Conflict Modal */}
      {conflictPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-slide-up">
            <h3 className="font-display text-lg font-bold text-stone-900">
              Replace cart items?
            </h3>
            <p className="mt-2 text-sm text-stone-600">
              Your cart currently contains dishes from{' '}
              <span className="font-semibold text-stone-900">{conflictPrompt.currentRestaurant}</span>.
              Do you want to discard those and add items from{' '}
              <span className="font-semibold text-brand-600">{conflictPrompt.newRestaurant}</span>?
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConflictPrompt(null)}
                className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
              >
                Keep Current
              </button>
              <button
                type="button"
                onClick={confirmReplaceCart}
                className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
              >
                Yes, Start Fresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Cart Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
          <div
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-stone-900 flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-brand-500" />
                  Your Cart
                </h2>
                {cart.restaurant_name && (
                  <p className="text-xs font-medium text-stone-500">
                    From {cart.restaurant_name}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="rounded-lg p-1.5 text-xs font-medium text-stone-400 hover:bg-red-50 hover:text-red-600"
                    title="Clear cart"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-50 text-brand-500">
                  <ShoppingBag className="h-9 w-9" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-stone-900">
                  Your cart is empty
                </h3>
                <p className="mt-1 text-sm text-stone-500">
                  Explore nearby restaurants and add delicious dishes to get started.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    navigate('/');
                  }}
                  className="mt-5 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600"
                >
                  Browse Restaurants
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  <div className="space-y-3">
                    {items.map((item) => (
                      <div
                        key={item.food_id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 bg-stone-50/70 p-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FoodImage
                            src={item.image_url}
                            alt={item.name}
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <VegBadge isVeg={item.is_veg} />
                              <p className="truncate text-sm font-semibold text-stone-900">
                                {item.name}
                              </p>
                            </div>
                            <p className="text-xs font-medium text-stone-500">
                              ₹{item.price} × {item.quantity} ={' '}
                              <span className="font-bold text-stone-800">
                                ₹{(item.price * item.quantity).toFixed(0)}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.food_id, item.quantity - 1)}
                              className="p-0.5 text-brand-600 hover:bg-brand-50 rounded"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-5 text-center text-xs font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.food_id, item.quantity + 1)}
                              className="p-0.5 text-brand-600 hover:bg-brand-50 rounded"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.food_id)}
                            className="p-1 text-stone-400 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Section */}
                  <div className="rounded-xl border border-dashed border-brand-200 bg-brand-50/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-stone-800">
                        <Tag className="h-3.5 w-3.5 text-brand-500" />
                        Apply Coupon
                      </span>
                      {bill.coupon_code && (
                        <button
                          type="button"
                          onClick={removeCoupon}
                          className="text-xs font-semibold text-red-600 hover:underline"
                        >
                          Remove ({bill.coupon_code})
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleApplyCoupon} className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Enter code (e.g. FEAST20)"
                        className="flex-1 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs uppercase focus:border-brand-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-stone-800"
                      >
                        Apply
                      </button>
                    </form>

                    {cart.available_coupons?.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {cart.available_coupons.map((c) => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => applyCoupon(c.code)}
                            title={c.description}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                              bill.coupon_code === c.code
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-700'
                                : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
                            }`}
                          >
                            {c.code}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Bill Breakdown */}
                  <div className="rounded-xl border border-stone-100 bg-stone-50 p-4 space-y-2 text-xs">
                    <div className="flex justify-between text-stone-600">
                      <span>Item Subtotal</span>
                      <span className="font-semibold text-stone-900">
                        ₹{Number(bill.subtotal || 0).toFixed(2)}
                      </span>
                    </div>
                    {Number(bill.discount_amount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-600 font-medium">
                        <span>Coupon Discount ({bill.coupon_code})</span>
                        <span>-₹{Number(bill.discount_amount).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-stone-600">
                      <span>Delivery Fee</span>
                      <span className="font-semibold text-stone-900">
                        {Number(bill.delivery_fee || 0) === 0
                          ? 'FREE'
                          : `₹${Number(bill.delivery_fee).toFixed(2)}`}
                      </span>
                    </div>
                    <div className="flex justify-between text-stone-600">
                      <span>GST & Restaurant Charges (5%)</span>
                      <span className="font-semibold text-stone-900">
                        ₹{Number(bill.tax_amount || 0).toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-stone-200 pt-2 text-sm font-extrabold text-stone-900">
                      <span>To Pay</span>
                      <span>₹{Number(bill.total_amount || 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-stone-100 p-4">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      navigate('/checkout');
                    }}
                    className="w-full rounded-xl bg-gradient-to-r from-brand-500 to-crimson-500 py-3 text-sm font-bold text-white shadow-lg transition hover:opacity-95"
                  >
                    Proceed to Checkout • ₹{Number(bill.total_amount || 0).toFixed(2)}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
