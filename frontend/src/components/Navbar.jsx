import {
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  ShoppingBag,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { POPULAR_LOCATIONS } from '../assets/constants';
import { notificationAPI } from '../services/api';
import { useAuth } from '../services/AuthContext';
import { useCart } from '../services/CartContext';

export default function Navbar() {
  const { user, token, logout, selectedLocation, updateLocation } = useAuth();
  const { totalItems, setDrawerOpen } = useCart();
  const navigate = useNavigate();

  const [locOpen, setLocOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    if (!token) return;
    try {
      const res = await notificationAPI.list();
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unread_count || 0);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    loadNotifications();
    if (!token) return;
    const timer = setInterval(loadNotifications, 15000);
    return () => clearInterval(timer);
  }, [token]);

  const handleMarkAllRead = async () => {
    try {
      await notificationAPI.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-crimson-500 text-white shadow-md">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-extrabold tracking-tight text-stone-900">
                Crave<span className="text-brand-500">Cloud</span>
              </span>
              <span className="hidden block text-[10px] font-semibold uppercase tracking-widest text-stone-400 sm:block">
                AWS Cloud Food Delivery
              </span>
            </div>
          </Link>

          {/* Location Selector */}
          <div className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setLocOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:border-brand-300 hover:bg-brand-50/50"
            >
              <MapPin className="h-4 w-4 text-brand-500" />
              <span className="max-w-[160px] truncate">{selectedLocation}</span>
              <ChevronDown className="h-3.5 w-3.5 text-stone-400" />
            </button>

            {locOpen && (
              <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-stone-100 bg-white p-2 shadow-xl animate-slide-up">
                <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Select Delivery Area
                </p>
                {POPULAR_LOCATIONS.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      updateLocation(loc);
                      setLocOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      selectedLocation === loc
                        ? 'bg-brand-50 font-bold text-brand-600'
                        : 'text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {loc}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Navigation Actions */}
        <nav className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/"
            className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100 sm:inline-block"
          >
            Explore
          </Link>

          {user?.role === 'customer' && (
            <>
              <Link
                to="/orders"
                className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100"
              >
                <Package className="h-4 w-4 text-brand-500" />
                <span className="hidden sm:inline">Track Orders</span>
              </Link>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="relative flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-sm font-bold text-brand-700 transition hover:bg-brand-100"
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="hidden sm:inline">Cart</span>
                {totalItems > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-500 px-1.5 text-[11px] font-extrabold text-white">
                    {totalItems}
                  </span>
                )}
              </button>
            </>
          )}

          {user?.role === 'restaurant_owner' && (
            <Link
              to="/restaurant-dashboard"
              className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-3.5 py-2 text-sm font-bold text-brand-700 hover:bg-brand-100"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Owner Console</span>
            </Link>
          )}

          {user?.role === 'delivery_partner' && (
            <Link
              to="/delivery-dashboard"
              className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-100"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Delivery Hub</span>
            </Link>
          )}

          {token && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  loadNotifications();
                }}
                className="relative rounded-xl border border-stone-200 p-2 text-stone-600 hover:bg-stone-50"
                title="Notifications (AWS SNS)"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-stone-100 bg-white p-3 shadow-2xl animate-slide-up">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                    <span className="text-xs font-bold text-stone-900">
                      Notifications (AWS SNS)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-semibold text-brand-600 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-stone-400">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.notification_id}
                          className={`rounded-xl p-2.5 text-xs ${
                            n.is_read ? 'bg-stone-50 text-stone-600' : 'bg-brand-50/70 text-stone-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold">{n.title}</span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-stone-400">
                              {n.channel === 'aws_sns' ? 'AWS SNS' : 'SNS Live'}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/profile"
                className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <User className="h-4 w-4 text-brand-500" />
                <span className="hidden max-w-[100px] truncate md:inline">
                  {user.name?.split(' ')[0]}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl p-2 text-stone-500 hover:bg-red-50 hover:text-red-600"
                title="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              className="rounded-xl bg-gradient-to-r from-brand-500 to-crimson-500 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
            >
              Sign In
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
