import { Bike, Store, User, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../services/AuthContext';

const ROLE_OPTIONS = [
  { id: 'customer', label: 'Customer', desc: 'Order delicious food', icon: User },
  { id: 'restaurant_owner', label: 'Restaurant Owner', desc: 'Manage menu & orders', icon: Store },
  { id: 'delivery_partner', label: 'Delivery Partner', desc: 'Deliver & earn', icon: Bike },
];

export default function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [cuisineTypes, setCuisineTypes] = useState('North Indian, Fast Food');
  const [vehicleType, setVehicleType] = useState('Electric Scooter');
  const [vehicleNumber, setVehicleNumber] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const routeAfterAuth = (userObj) => {
    if (userObj.role === 'restaurant_owner') navigate('/restaurant-dashboard');
    else if (userObj.role === 'delivery_partner') navigate('/delivery-dashboard');
    else navigate('/');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const userObj = await login(email, password);
        routeAfterAuth(userObj);
      } else {
        const payload = {
          name,
          email,
          password,
          phone,
          role,
          ...(role === 'restaurant_owner' && {
            restaurant_name: restaurantName,
            cuisine_types: cuisineTypes,
          }),
          ...(role === 'delivery_partner' && {
            vehicle_type: vehicleType,
            vehicle_number: vehicleNumber,
          }),
        };
        const userObj = await register(payload);
        routeAfterAuth(userObj);
      }
    } catch (err) {
      const apiErr = err.response?.data?.error;
      if (mode === 'login' && err.response?.status === 401) {
        setError(
          `${apiErr || 'Invalid email or password'}. If you haven't created this account on the live site yet, click "Create Account" above.`
        );
      } else {
        setError(apiErr || 'Authentication failed. Check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail, demoPassword) => {
    setError('');
    setLoading(true);
    try {
      const userObj = await login(demoEmail, demoPassword);
      routeAfterAuth(userObj);
    } catch (err) {
      setError(err.response?.data?.error || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-5xl items-center px-4 py-10 sm:px-6">
      <div className="grid w-full overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl lg:grid-cols-12">
        {/* Left Branding & Demo Accounts */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-brand-500 via-brand-600 to-crimson-600 p-8 text-white lg:col-span-5">
          <div>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <h1 className="mt-6 font-display text-3xl font-extrabold leading-tight">
              Welcome to CraveCloud
            </h1>
            <p className="mt-2 text-sm text-white/90">
              Full-stack AWS Cloud Food Delivery platform supporting Customers, Restaurant
              Owners, and Delivery Partners.
            </p>
          </div>

          <div className="mt-8 rounded-2xl bg-black/20 p-4 backdrop-blur-sm space-y-2.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-white/90">
              One-Click Demo Logins
            </p>
            <button
              type="button"
              onClick={() => quickLogin('customer@cravecloud.com', 'Customer@123')}
              className="w-full rounded-xl bg-white/95 px-3.5 py-2 text-left text-xs font-bold text-stone-900 transition hover:bg-white"
            >
              🛒 Customer Demo — Aarav Sharma
            </button>
            <button
              type="button"
              onClick={() => quickLogin('owner@spicegarden.com', 'Owner@123')}
              className="w-full rounded-xl bg-white/95 px-3.5 py-2 text-left text-xs font-bold text-stone-900 transition hover:bg-white"
            >
              🍳 Restaurant Owner — Spice Garden
            </button>
            <button
              type="button"
              onClick={() => quickLogin('partner@cravecloud.com', 'Partner@123')}
              className="w-full rounded-xl bg-white/95 px-3.5 py-2 text-left text-xs font-bold text-stone-900 transition hover:bg-white"
            >
              🛵 Delivery Partner — Vikram Reddy
            </button>
          </div>
        </div>

        {/* Right Form */}
        <div className="p-8 lg:col-span-7">
          <div className="flex gap-2 rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition ${
                mode === 'login' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition ${
                mode === 'register' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="text-xs font-bold text-stone-600">Choose Account Role</label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {ROLE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const active = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRole(opt.id)}
                          className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                            active
                              ? 'border-brand-500 bg-brand-50 text-brand-700'
                              : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span className="mt-1 text-[11px] font-bold">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-stone-600">Full Name</label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-stone-600">Phone Number</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="text-xs font-bold text-stone-600">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-stone-600">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>

            {mode === 'register' && role === 'restaurant_owner' && (
              <div className="grid gap-3 rounded-xl bg-brand-50/50 p-3.5 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-stone-700">Restaurant Name</label>
                  <input
                    required
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="e.g. Aroma Bistro"
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-700">Cuisines (comma separated)</label>
                  <input
                    value={cuisineTypes}
                    onChange={(e) => setCuisineTypes(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            {mode === 'register' && role === 'delivery_partner' && (
              <div className="grid gap-3 rounded-xl bg-emerald-50/50 p-3.5 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-stone-700">Vehicle Type</label>
                  <input
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-700">Vehicle Number</label>
                  <input
                    required
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="KA-01-XX-1234"
                    className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-brand-500 to-crimson-500 py-3 text-sm font-extrabold text-white shadow-lg transition hover:opacity-95 disabled:opacity-60"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In to CraveCloud'
                  : 'Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
