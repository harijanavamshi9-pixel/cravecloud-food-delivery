import { CheckCircle2, ChefHat, Clock, MapPin, PackageCheck, ShoppingBag, Truck, XCircle } from 'lucide-react';

const STEPS = [
  { key: 'placed', label: 'Order Placed', icon: ShoppingBag, eta: '28 mins', pct: 16, headline: 'Waiting for restaurant to accept' },
  { key: 'accepted', label: 'Accepted', icon: CheckCircle2, eta: '24 mins', pct: 32, headline: 'Restaurant accepted your order' },
  { key: 'preparing', label: 'Preparing', icon: ChefHat, eta: '18 mins', pct: 52, headline: 'Chef is freshly preparing your meal' },
  { key: 'ready_for_pickup', label: 'Ready', icon: PackageCheck, eta: '12 mins', pct: 70, headline: 'Packed & waiting for delivery partner' },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Truck, eta: '6 mins', pct: 88, headline: 'Rider is on the way to your doorstep' },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2, eta: 'Delivered', pct: 100, headline: 'Order delivered! Enjoy your meal' },
];

export default function OrderTimeline({ order }) {
  const status = order?.order_status || 'placed';
  const isTerminated = status === 'cancelled' || status === 'rejected';
  const activeIdx = Math.max(0, STEPS.findIndex((s) => s.key === status));
  const currentStep = STEPS[activeIdx] || STEPS[0];

  if (isTerminated) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
          <XCircle className="h-5 w-5" />
          <span>
            Order {status === 'cancelled' ? 'Cancelled' : 'Declined by Restaurant'}
          </span>
        </div>
        {order.cancellation_reason && (
          <p className="mt-1 text-xs text-red-600">Reason: {order.cancellation_reason}</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Live Route & ETA Bar */}
      <div className="rounded-xl border border-brand-100 bg-gradient-to-r from-brand-50/70 to-amber-50/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-stone-900">{currentStep.headline}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-extrabold text-brand-600 shadow-sm">
            <Clock className="h-3 w-3" />
            {status === 'delivered' ? 'Delivered' : `ETA: ${currentStep.eta}`}
          </span>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              status === 'delivered'
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-brand-500 to-crimson-500'
            }`}
            style={{ width: `${currentStep.pct}%` }}
          />
        </div>
        {order?.delivery_address?.street && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-stone-600">
            <MapPin className="h-3 w-3 text-brand-500 shrink-0" />
            Delivering to: {order.delivery_address.street}, {order.delivery_address.city}
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const completed = idx <= activeIdx;
          const current = idx === activeIdx;
          return (
            <div
              key={step.key}
              className={`flex flex-col items-center rounded-xl p-2.5 text-center transition ${
                current
                  ? 'border border-brand-300 bg-brand-50 text-brand-700 shadow-sm'
                  : completed
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-stone-50 text-stone-400'
              }`}
            >
              <Icon className={`h-4 w-4 ${current ? 'animate-pulse' : ''}`} />
              <span className="mt-1.5 text-[11px] font-semibold leading-tight">{step.label}</span>
            </div>
          );
        })}
      </div>

      {order.status_history?.length > 0 && (
        <div className="rounded-xl bg-stone-50 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Live Activity & AWS SNS Log
          </p>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {[...order.status_history].reverse().map((entry, idx) => (
              <div key={idx} className="flex items-start justify-between gap-3 text-xs">
                <span className="text-stone-700 font-medium">{entry.note}</span>
                <span className="shrink-0 text-[11px] text-stone-400">
                  {new Date(entry.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
