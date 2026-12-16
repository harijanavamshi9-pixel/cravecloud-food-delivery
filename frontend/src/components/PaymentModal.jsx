import { CheckCircle2, CreditCard, Lock, QrCode, ShieldCheck, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'];
const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra'];

export default function PaymentModal({
  open,
  amount,
  initialMethod = 'UPI',
  onClose,
  onConfirm,
}) {
  const [method, setMethod] = useState(initialMethod === 'Cash on Delivery' ? 'UPI' : initialMethod);
  const [upiApp, setUpiApp] = useState('Google Pay');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [bankName, setBankName] = useState(BANKS[0]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMethod(initialMethod === 'Cash on Delivery' ? 'UPI' : initialMethod);
      setError('');
      setProcessing(false);
    }
  }, [open, initialMethod]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    let paymentDetails = {};
    if (method === 'UPI') {
      const cleaned = upiId.trim();
      if (!cleaned || !cleaned.includes('@') || cleaned.length < 4) {
        setError('Enter a valid UPI ID (e.g. yourname@okaxis) or click "Use Demo UPI"');
        return;
      }
      paymentDetails = { upi_app: upiApp, upi_id: cleaned };
    } else if (method === 'Card') {
      const digits = cardNumber.replace(/\s+/g, '');
      if (digits.length < 12 || !cardExpiry.trim() || cardCvv.length < 3) {
        setError('Please enter valid card details or click "Fill Demo Card"');
        return;
      }
      paymentDetails = { card_last4: digits.slice(-4), card_holder: cardName || 'Customer' };
    } else if (method === 'Net Banking') {
      paymentDetails = { bank_name: bankName };
    }

    setProcessing(true);
    try {
      await new Promise((r) => setTimeout(r, 900));
      await onConfirm({ payment_method: method, payment_details: paymentDetails });
    } catch (err) {
      setError(err.response?.data?.error || 'Payment verification failed');
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-brand-500 to-crimson-500 px-6 py-4 text-white">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/85">
              <Lock className="h-3 w-3" /> CraveCloud Secure Pay
            </p>
            <h3 className="font-display text-xl font-extrabold">
              Pay ₹{Number(amount || 0).toFixed(2)}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            className="rounded-xl p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Method Tabs */}
        <div className="flex gap-1.5 border-b border-stone-100 bg-stone-50 px-4 py-2.5">
          {[
            { id: 'UPI', label: 'UPI', icon: Smartphone },
            { id: 'Card', label: 'Card', icon: CreditCard },
            { id: 'Net Banking', label: 'Net Banking', icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = method === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={processing}
                onClick={() => {
                  setMethod(tab.id);
                  setError('');
                }}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-white text-brand-600 shadow-sm ring-1 ring-brand-200'
                    : 'text-stone-600 hover:bg-white/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {method === 'UPI' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold text-stone-600">Select UPI App</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {UPI_APPS.map((app) => (
                    <button
                      key={app}
                      type="button"
                      onClick={() => setUpiApp(app)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        upiApp === app
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {app}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-600">Enter UPI ID</label>
                  <button
                    type="button"
                    onClick={() => setUpiId('demo@okaxis')}
                    className="text-[11px] font-bold text-brand-600 hover:underline"
                  >
                    Use Demo UPI (demo@okaxis)
                  </button>
                </div>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis / mobile@ybl"
                  className="mt-1.5 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>

              {/* Scan & Pay QR preview */}
              <div className="flex items-center gap-3 rounded-2xl border border-dashed border-stone-200 bg-stone-50 p-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white border border-stone-200 text-stone-800">
                  <QrCode className="h-9 w-9" />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-stone-800">Scan & Pay via {upiApp}</p>
                  <p className="text-stone-500">Merchant VPA: cravecloud@okicici</p>
                </div>
              </div>
            </div>
          )}

          {method === 'Card' && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setCardNumber('4532 8810 2234 4242');
                    setCardExpiry('12/28');
                    setCardCvv('842');
                    setCardName('Aarav Sharma');
                  }}
                  className="text-[11px] font-bold text-brand-600 hover:underline"
                >
                  Fill Demo Card
                </button>
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">Card Number</label>
                <input
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  placeholder="4532 8810 2234 4242"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-stone-600">Expiry (MM/YY)</label>
                  <input
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    placeholder="12/28"
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-stone-600">CVV</label>
                  <input
                    type="password"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value)}
                    placeholder="123"
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-stone-600">Cardholder Name</label>
                <input
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Name on card"
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {method === 'Net Banking' && (
            <div>
              <label className="text-xs font-bold text-stone-600">Select Your Bank</label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm font-medium"
              >
                {BANKS.map((bank) => (
                  <option key={bank} value={bank}>
                    {bank}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={processing}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {processing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Verifying {method} Payment...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Verify & Pay ₹{Number(amount || 0).toFixed(2)}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
