import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { cartAPI } from './api';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);

const EMPTY_CART = {
  restaurant_id: null,
  restaurant_name: null,
  items: [],
  coupon_code: null,
  bill: {
    subtotal: 0,
    discount_amount: 0,
    delivery_fee: 0,
    tax_amount: 0,
    total_amount: 0,
    coupon_code: null,
    coupon_message: null,
  },
  available_coupons: [],
};

export function CartProvider({ children }) {
  const { user, token } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [conflictPrompt, setConflictPrompt] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2900 ? null : prev));
    }, 3000);
  }, []);

  const fetchCart = useCallback(async () => {
    if (!token || user?.role !== 'customer') {
      setCart(EMPTY_CART);
      return;
    }
    try {
      const res = await cartAPI.get();
      setCart(res.data);
    } catch {
      setCart(EMPTY_CART);
    }
  }, [token, user?.role]);

  useEffect(() => {
    fetchCart();
  }, [fetchCart]);

  const addItem = async (foodId, quantity = 1, replaceCart = false) => {
    if (!token) {
      showToast('Please sign in as a customer to add items to your cart', 'error');
      return { requiresAuth: true };
    }
    if (user?.role !== 'customer') {
      showToast('Switch to a Customer account to order food', 'error');
      return { error: true };
    }
    try {
      const res = await cartAPI.addItem({ food_id: foodId, quantity, replace_cart: replaceCart });
      setCart(res.data);
      setConflictPrompt(null);
      showToast('Added to cart!');
      return { ok: true };
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.conflict) {
        setConflictPrompt({
          foodId,
          quantity,
          currentRestaurant: err.response.data.current_restaurant_name,
          newRestaurant: err.response.data.new_restaurant_name,
        });
        return { conflict: true };
      }
      showToast(err.response?.data?.error || 'Could not add item', 'error');
      return { error: true };
    }
  };

  const confirmReplaceCart = async () => {
    if (!conflictPrompt) return;
    await addItem(conflictPrompt.foodId, conflictPrompt.quantity, true);
  };

  const updateQuantity = async (foodId, quantity) => {
    try {
      const res = await cartAPI.updateItem(foodId, quantity);
      setCart(res.data);
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to update quantity', 'error');
    }
  };

  const removeItem = async (foodId) => {
    try {
      const res = await cartAPI.removeItem(foodId);
      setCart(res.data);
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to remove item', 'error');
    }
  };

  const applyCoupon = async (code) => {
    try {
      const res = await cartAPI.applyCoupon(code);
      setCart(res.data);
      showToast(`Coupon ${code.toUpperCase()} applied!`);
      return { ok: true };
    } catch (err) {
      const msg = err.response?.data?.error || 'Invalid coupon';
      showToast(msg, 'error');
      return { error: msg };
    }
  };

  const removeCoupon = async () => {
    try {
      const res = await cartAPI.removeCoupon();
      setCart(res.data);
      showToast('Coupon removed');
    } catch {
      // ignore
    }
  };

  const clearCart = async () => {
    try {
      const res = await cartAPI.clear();
      setCart(res.data);
    } catch {
      setCart(EMPTY_CART);
    }
  };

  const totalItems = (cart.items || []).reduce((acc, item) => acc + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        totalItems,
        drawerOpen,
        setDrawerOpen,
        conflictPrompt,
        setConflictPrompt,
        confirmReplaceCart,
        addItem,
        updateQuantity,
        removeItem,
        applyCoupon,
        removeCoupon,
        clearCart,
        fetchCart,
        toast,
        showToast,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
