import { MapPin, Plus, Trash2, User } from 'lucide-react';
import { useState } from 'react';
import { POPULAR_LOCATIONS } from '../assets/constants';
import { authAPI } from '../services/api';
import { useAuth } from '../services/AuthContext';
import { useCart } from '../services/CartContext';

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useCart();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [location, setLocation] = useState(user?.selected_location || POPULAR_LOCATIONS[0]);
  const [saving, setSaving] = useState(false);

  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    street: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '',
    landmark: '',
  });

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authAPI.updateProfile({ name, phone, selected_location: location });
      await refreshUser();
      showToast('Profile updated!');
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      await authAPI.addAddress(newAddr);
      await refreshUser();
      setNewAddr({ label: 'Home', street: '', city: 'Bengaluru', state: 'Karnataka', pincode: '', landmark: '' });
      showToast('Address added!');
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not add address', 'error');
    }
  };

  const handleSetDefault = async (addressId) => {
    await authAPI.updateAddress(addressId, { is_default: true });
    await refreshUser();
    showToast('Default address updated');
  };

  const handleDeleteAddr = async (addressId) => {
    await authAPI.deleteAddress(addressId);
    await refreshUser();
    showToast('Address removed');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <h1 className="font-display text-2xl font-extrabold text-stone-900 sm:text-3xl">
        Account & Delivery Addresses
      </h1>

      {/* Profile Details */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-600">
            <User className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-stone-900">{user?.email}</h2>
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-bold uppercase text-stone-600">
              {user?.role?.replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs font-bold text-stone-600">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-stone-600">Phone</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-stone-600">Preferred Zone</label>
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
            >
              {POPULAR_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-brand-500 px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-600"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      {/* Saved Addresses */}
      {user?.role === 'customer' && (
        <div className="rounded-2xl border border-stone-100 bg-white p-6 shadow-card space-y-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-stone-900">
            <MapPin className="h-5 w-5 text-brand-500" /> Saved Delivery Addresses
          </h2>

          <div className="grid gap-3 sm:grid-cols-2">
            {(user.addresses || []).map((addr) => (
              <div
                key={addr.address_id}
                className={`rounded-xl border p-4 ${
                  addr.is_default ? 'border-brand-300 bg-brand-50/40' : 'border-stone-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-md bg-stone-900 px-2 py-0.5 text-[11px] font-bold text-white">
                    {addr.label}
                  </span>
                  <div className="flex items-center gap-2">
                    {!addr.is_default && (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(addr.address_id)}
                        className="text-xs font-bold text-brand-600 hover:underline"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteAddr(addr.address_id)}
                      className="text-stone-400 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs font-semibold text-stone-800">{addr.street}</p>
                <p className="text-xs text-stone-500">
                  {addr.city}, {addr.state} - {addr.pincode}
                </p>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="space-y-3 rounded-xl bg-stone-50 p-4">
            <p className="flex items-center gap-1 text-xs font-bold text-stone-700">
              <Plus className="h-4 w-4 text-brand-500" /> Add New Address
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                placeholder="Label (Home/Work)"
                value={newAddr.label}
                onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="City"
                value={newAddr.city}
                onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
              />
              <input
                required
                placeholder="Pincode"
                value={newAddr.pincode}
                onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
              />
            </div>
            <input
              required
              placeholder="Full Street Address"
              value={newAddr.street}
              onChange={(e) => setNewAddr({ ...newAddr, street: e.target.value })}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800"
            >
              Add Address
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
