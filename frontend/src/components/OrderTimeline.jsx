import { CheckCircle2, ChefHat, PackageCheck, ShoppingBag, Truck, XCircle } from 'lucide-react';

const STEPS = [
  { key: 'placed', label: 'Order Placed', icon: ShoppingBag },
  { key: 'accepted', label: 'Accepted', icon: CheckCircle2 },
  { key: 'preparing', label: 'Preparing', icon: ChefHat },
  { key: 'ready_for_pickup', label: 'Ready', icon: PackageCheck },
  { key: 'out_for_delivery', label: 'Out for Delivery', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
];

export default function OrderTimeline({ order }) {
  const status = order?.order_status || 'placed';
  const isTerminated = status === 'cancelled' || status === 'rejected';
  const activeIdx = STEPS.findIndex((s) => s.key === status);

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
