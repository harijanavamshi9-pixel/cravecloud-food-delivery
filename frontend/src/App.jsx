import { BrowserRouter, Route, Routes } from 'react-router-dom';
import CartDrawer from './components/CartDrawer';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import DeliveryDashboard from './dashboards/DeliveryDashboard';
import RestaurantDashboard from './dashboards/RestaurantDashboard';
import AuthPage from './pages/AuthPage';
import CheckoutPage from './pages/CheckoutPage';
import HomePage from './pages/HomePage';
import OrdersPage from './pages/OrdersPage';
import ProfilePage from './pages/ProfilePage';
import RestaurantDetailPage from './pages/RestaurantDetailPage';
import { AuthProvider } from './services/AuthContext';
import { CartProvider, useCart } from './services/CartContext';

function ToastBanner() {
  const { toast } = useCart();
  if (!toast) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 animate-slide-up">
      <div
        className={`rounded-xl px-4 py-3 text-xs font-bold text-white shadow-xl ${
          toast.type === 'error' ? 'bg-red-600' : 'bg-stone-900'
        }`}
      >
        {toast.message}
      </div>
    </div>
  );
}

function AppShell() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FFFBF7]">
      <Navbar />
      <CartDrawer />
      <ToastBanner />

      <div className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/restaurants/:id" element={<RestaurantDetailPage />} />
          <Route
            path="/checkout"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <CheckoutPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <OrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/restaurant-dashboard"
            element={
              <ProtectedRoute allowedRoles={['restaurant_owner']}>
                <RestaurantDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/delivery-dashboard"
            element={
              <ProtectedRoute allowedRoles={['delivery_partner']}>
                <DeliveryDashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
      </div>

      <footer className="border-t border-stone-200/70 bg-white py-6 text-center text-xs text-stone-500">
        CraveCloud Food Delivery Platform • Built with React, Tailwind CSS, Flask, AWS DynamoDB, IAM, SNS & EC2
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <AppShell />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
