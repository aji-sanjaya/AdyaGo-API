import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import ThemeToggle from './components/ThemeToggle';
import TopProgressBar from './components/ui/TopProgressBar';
import ReauthModal from './components/common/ReauthModal';
import LoginPage from './pages/auth/login/LoginPage';
import SelectRolePage from './pages/auth/select-role/SelectRolePage';
import HomePage from './pages/home/HomePage';
import ProcurementDashboardPage from './pages/dashboard/procurement/ProcurementDashboardPage';
import SalesDashboardPage from './pages/dashboard/sales/SalesDashboardPage';
import DeliveryDashboardPage from './pages/dashboard/delivery/DeliveryDashboardPage';
import WarehouseDashboardPage from './pages/dashboard/warehouse/WarehouseDashboardPage';
import CreatePrPage from './pages/requisition/create-pr/CreatePrPage';
import CreateRequisitionPage from './pages/requisition/create-pr/CreateRequisitionPage';
import PrReadinessPage from './pages/requisition/readiness/PrReadinessPage';
import CreatePoPage from './pages/order/create-po/CreatePoPage';
import CreatePurchaseOrderPage from './pages/order/create-po/CreatePurchaseOrderPage';
import PoReadinessPage from './pages/order/readiness/PoReadinessPage';
import CreateGrPage from './pages/receipt/create-gr/CreateGrPage';
import CreateReceiptPage from './pages/receipt/create-gr/CreateReceiptPage';
import GrReadinessPage from './pages/receipt/readiness/GrReadinessPage';
import ApInvoiceListPage from './pages/ap-invoice/ApInvoiceListPage';
import ApInvoiceDetailPage from './pages/ap-invoice/ApInvoiceDetailPage';
import ApReadinessPage from './pages/ap-invoice/readiness/ApReadinessPage';
import ApPaymentListPage from './pages/ap-payment/ApPaymentListPage';
import ApPaymentDetailPage from './pages/ap-payment/ApPaymentDetailPage';
import ApPaymentReadinessPage from './pages/ap-payment/readiness/ApPaymentReadinessPage';
import ProcurementReportPage from './pages/procurement-report/ProcurementReportPage';
import DeliveryOutstandingPage from './pages/delivery-outstanding/DeliveryOutstandingPage';
import CustomerRecapShipmentPage from './pages/customer-recap-shipment/CustomerRecapShipmentPage';
import SppListPage from './pages/spp-list/SppListPage';
import PurchaseOrderReportPage from './pages/purchase-order-report/PurchaseOrderReportPage';
import MaterialReceiptReportPage from './pages/material-receipt-report/MaterialReceiptReportPage';
import AgingApReportPage from './pages/aging-ap-report/AgingApReportPage';
import AgingArReportPage from './pages/aging-ar-report/AgingArReportPage';
import SalesCostingPage from './pages/sales-costing/SalesCostingPage';
import ApprovalPrPage from './pages/approval-pr/ApprovalPrPage';
import SalesOrderListPage from './pages/sales-order/SalesOrderListPage';
import SalesOrderDetailPage from './pages/sales-order/SalesOrderDetailPage';
import SalesOrderReadinessPage from './pages/sales-order/readiness/SalesOrderReadinessPage';
import DeliveryScheduleListPage from './pages/delivery-schedule/DeliveryScheduleListPage';
import DeliveryScheduleDetailPage from './pages/delivery-schedule/DeliveryScheduleDetailPage';
import DeliveryScheduleReadinessPage from './pages/delivery-schedule/readiness/DeliveryScheduleReadinessPage';
import CustomerShipmentListPage from './pages/customer-shipment/CustomerShipmentListPage';
import CustomerShipmentDetailPage from './pages/customer-shipment/CustomerShipmentDetailPage';
import CustomerShipmentReadinessPage from './pages/customer-shipment/readiness/CustomerShipmentReadinessPage';
import ArInvoiceListPage from './pages/ar-invoice/ArInvoiceListPage';
import ArInvoiceDetailPage from './pages/ar-invoice/ArInvoiceDetailPage';
import ArInvoiceReadinessPage from './pages/ar-invoice/readiness/ArInvoiceReadinessPage';
import ArReceiptListPage from './pages/ar-receipt/ArReceiptListPage';
import ArReceiptDetailPage from './pages/ar-receipt/ArReceiptDetailPage';
import ArReceiptReadinessPage from './pages/ar-receipt/readiness/ArReceiptReadinessPage';
import ConversationAIPage from './pages/conversation-ai/ConversationAIPage';
import AiOfficeMarketingPage from './pages/ai-office-marketing/AiOfficeMarketingPage';

function ApPaymentIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <ApPaymentDetailPage key={docId} />;
  }
  return <ApPaymentListPage />;
}

function SalesOrderIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <SalesOrderDetailPage key={docId} />;
  }
  return <SalesOrderListPage />;
}

function DeliveryScheduleIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <DeliveryScheduleDetailPage key={docId} />;
  }
  return <DeliveryScheduleListPage />;
}

function CustomerShipmentIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <CustomerShipmentDetailPage key={docId} />;
  }
  return <CustomerShipmentListPage />;
}

function ArInvoiceIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <ArInvoiceDetailPage key={docId} />;
  }
  return <ArInvoiceListPage />;
}

function RequisitionIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <CreateRequisitionPage key={docId} documentIdParam={docId} />;
  }

  return <CreatePrPage />;
}

function PoIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <CreatePurchaseOrderPage key={docId} documentIdParam={docId} />;
  }

  return <CreatePoPage />;
}

function GrIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <CreateReceiptPage key={docId} documentIdParam={docId} />;
  }

  return <CreateGrPage />;
}

function ApInvoiceIndexDispatcher() {
  const [searchParams] = useSearchParams();
  const docId = searchParams.get('documentID') || searchParams.get('document_id');

  if (docId) {
    return <ApInvoiceDetailPage key={docId} />;
  }

  return <ApInvoiceListPage />;
}

function LegacyRouteRedirect({ to }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search || ''}`} replace />;
}

function AppContent() {
  const { isDark } = useTheme();
  const { isReauthOpen, closeReauthModal, handleReauthSuccess } = useAuth();
  const location = useLocation();

  const isModulePage =
    location.pathname.includes('-dashboard') ||
    location.pathname.startsWith('/requisitions') ||
    location.pathname.startsWith('/create-pr') ||
    location.pathname.startsWith('/purchase-orders') ||
    location.pathname.startsWith('/create-po') ||
    location.pathname.startsWith('/material-receipts') ||
    location.pathname.startsWith('/create-gr') ||
    location.pathname.startsWith('/ap-invoice') ||
    location.pathname.startsWith('/ap-payment') ||
    location.pathname.startsWith('/sales-order') ||
    location.pathname.startsWith('/delivery-schedule') ||
    location.pathname.startsWith('/customer-shipment') ||
    location.pathname.startsWith('/ar-invoice') ||
    location.pathname.startsWith('/ar-receipt') ||
    location.pathname.startsWith('/procurement-report') ||
    location.pathname.startsWith('/delivery-outstanding') ||
    location.pathname.startsWith('/customer-recap-shipment') ||
    location.pathname.startsWith('/spp-list') ||
    location.pathname.startsWith('/aging-ar-invoice-report') ||
    location.pathname.startsWith('/sales-costing') ||
    location.pathname.startsWith('/approval-pr') ||
    location.pathname.startsWith('/purchase-order-report') ||
    location.pathname.startsWith('/material-receipt-reports') ||
    location.pathname.startsWith('/aging-ap-invoice-report') ||
    location.pathname.startsWith('/conversation-ai') ||
    location.pathname.startsWith('/ai-office-marketing');

  return (
    <>
      {isModulePage ? (
        <main className="w-full min-h-screen">
          <TopProgressBar />
          <Routes>
            <Route
              path="/procurement-dashboard"
              element={
                <ProtectedRoute>
                  <ProcurementDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales-dashboard"
              element={
                <ProtectedRoute>
                  <SalesDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/delivery-dashboard"
              element={
                <ProtectedRoute>
                  <DeliveryDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/warehouse-dashboard"
              element={
                <ProtectedRoute>
                  <WarehouseDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/requisitions"
              element={
                <ProtectedRoute>
                  <RequisitionIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/requisitions/new"
              element={
                <ProtectedRoute>
                  <CreateRequisitionPage key="new" documentIdParam="new" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/requisitions/readiness"
              element={
                <ProtectedRoute>
                  <PrReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route path="/create-pr" element={<LegacyRouteRedirect to="/requisitions" />} />
            <Route path="/create-pr/new" element={<Navigate to="/requisitions/new" replace />} />
            <Route path="/create-pr/readiness" element={<Navigate to="/requisitions/readiness" replace />} />
            <Route
              path="/purchase-orders"
              element={
                <ProtectedRoute>
                  <PoIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/purchase-orders/new"
              element={
                <ProtectedRoute>
                  <CreatePurchaseOrderPage key="new" documentIdParam="new" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/purchase-orders/readiness"
              element={
                <ProtectedRoute>
                  <PoReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route path="/create-po" element={<LegacyRouteRedirect to="/purchase-orders" />} />
            <Route path="/create-po/new" element={<Navigate to="/purchase-orders/new" replace />} />
            <Route path="/create-po/readiness" element={<Navigate to="/purchase-orders/readiness" replace />} />
            <Route
              path="/material-receipts"
              element={
                <ProtectedRoute>
                  <GrIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/material-receipts/new"
              element={
                <ProtectedRoute>
                  <CreateReceiptPage key="new" documentIdParam="new" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/material-receipts/readiness"
              element={
                <ProtectedRoute>
                  <GrReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route path="/create-gr" element={<LegacyRouteRedirect to="/material-receipts" />} />
            <Route path="/create-gr/new" element={<Navigate to="/material-receipts/new" replace />} />
            <Route path="/create-gr/readiness" element={<Navigate to="/material-receipts/readiness" replace />} />
            <Route
              path="/ap-invoice"
              element={
                <ProtectedRoute>
                  <ApInvoiceIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ap-invoice/new"
              element={
                <ProtectedRoute>
                  <ApInvoiceDetailPage key="new" isNew />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ap-invoice/readiness"
              element={
                <ProtectedRoute>
                  <ApReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ap-payment"
              element={
                <ProtectedRoute>
                  <ApPaymentIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ap-payment/new"
              element={
                <ProtectedRoute>
                  <ApPaymentDetailPage key="new" isCreate />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ap-payment/readiness"
              element={
                <ProtectedRoute>
                  <ApPaymentReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ar-receipt"
              element={
                <ProtectedRoute>
                  <ArReceiptListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ar-receipt/new"
              element={
                <ProtectedRoute>
                  <ArReceiptDetailPage key="new" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ar-receipt/readiness"
              element={
                <ProtectedRoute>
                  <ArReceiptReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ar-receipt/:id"
              element={
                <ProtectedRoute>
                  <ArReceiptDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales-order"
              element={
                <ProtectedRoute>
                  <SalesOrderIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales-order/readiness"
              element={
                <ProtectedRoute>
                  <SalesOrderReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/delivery-schedule"
              element={
                <ProtectedRoute>
                  <DeliveryScheduleIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/delivery-schedule/readiness"
              element={
                <ProtectedRoute>
                  <DeliveryScheduleReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customer-shipment"
              element={
                <ProtectedRoute>
                  <CustomerShipmentIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customer-shipment/readiness"
              element={
                <ProtectedRoute>
                  <CustomerShipmentReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ar-invoice"
              element={
                <ProtectedRoute>
                  <ArInvoiceIndexDispatcher />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ar-invoice/readiness"
              element={
                <ProtectedRoute>
                  <ArInvoiceReadinessPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/procurement-report"
              element={
                <ProtectedRoute>
                  <ProcurementReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/delivery-outstanding"
              element={
                <ProtectedRoute>
                  <DeliveryOutstandingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/customer-recap-shipment"
              element={
                <ProtectedRoute>
                  <CustomerRecapShipmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/spp-list"
              element={
                <ProtectedRoute>
                  <SppListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/aging-ar-invoice-report"
              element={
                <ProtectedRoute>
                  <AgingArReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sales-costing"
              element={
                <ProtectedRoute>
                  <SalesCostingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/approval-pr"
              element={
                <ProtectedRoute>
                  <ApprovalPrPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/purchase-order-report"
              element={
                <ProtectedRoute>
                  <PurchaseOrderReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/material-receipt-reports"
              element={
                <ProtectedRoute>
                  <MaterialReceiptReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/aging-ap-invoice-report"
              element={
                <ProtectedRoute>
                  <AgingApReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/conversation-ai"
              element={
                <ProtectedRoute>
                  <ConversationAIPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-office-marketing"
              element={
                <ProtectedRoute>
                  <AiOfficeMarketingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-office-marketing/*"
              element={
                <ProtectedRoute>
                  <AiOfficeMarketingPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </main>
      ) : (
        <div
          className={`min-h-screen w-full flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 relative overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-300 ${
            isDark ? 'bg-[#080c14] text-slate-100' : 'bg-slate-50 text-slate-800'
          }`}
        >
          {/* Top Cyber Transition Bar */}
          <TopProgressBar />

          {/* Floating Theme Switcher */}
          <ThemeToggle />

          {/* Cyber Grid Layer */}
          <div
            className={`absolute inset-0 pointer-events-none -z-20 transition-opacity duration-500 ${
              isDark
                ? 'bg-[radial-gradient(#1e293b_1px,transparent_1px)] opacity-50'
                : 'bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] opacity-70'
            } [background-size:28px_28px]`}
          />

          {/* Ambient Glow Lights */}
          <div
            className={`absolute top-0 left-1/4 -translate-x-1/2 w-[700px] h-[400px] blur-[120px] pointer-events-none -z-10 transition-all duration-500 ${
              isDark
                ? 'bg-gradient-to-b from-indigo-600/20 via-cyan-500/10 to-transparent'
                : 'bg-gradient-to-b from-indigo-400/20 via-cyan-400/15 to-transparent'
            }`}
          />
          <div
            className={`absolute bottom-0 right-1/4 w-[600px] h-[400px] blur-[120px] pointer-events-none -z-10 transition-all duration-500 ${
              isDark
                ? 'bg-gradient-to-t from-cyan-600/15 via-indigo-600/10 to-transparent'
                : 'bg-gradient-to-t from-cyan-500/10 via-indigo-400/10 to-transparent'
            }`}
          />

          {/* Main Routed Area */}
          <main className="w-full flex justify-center items-center z-10 my-auto">
            <Routes>
              {/* Public Route */}
              <Route path="/login" element={<LoginPage />} />

              {/* Context Selection (Semi-protected) */}
              <Route path="/select-role" element={<SelectRolePage />} />

              {/* Protected Main Home Portal Route */}
              <Route
                path="/home"
                element={
                  <ProtectedRoute>
                    <HomePage />
                  </ProtectedRoute>
                }
              />

              {/* Module Routes */}
              <Route
                path="/procurement-dashboard"
                element={
                  <ProtectedRoute>
                    <ProcurementDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sales-dashboard"
                element={
                  <ProtectedRoute>
                    <SalesDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Default Redirects to /home */}
              <Route path="/dashboard" element={<Navigate to="/home" replace />} />
              <Route path="/" element={<Navigate to="/home" replace />} />
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </main>

          {/* High-Tech Footer */}
          <footer
            className={`mt-8 text-center text-xs font-mono flex items-center justify-center gap-3 transition-colors ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            <span>ADYAWINSA GROUP</span>
            <span>&copy; {new Date().getFullYear()}</span>
          </footer>
        </div>
      )}

      {/* Global Re-authentication Modal when token expires */}
      <ReauthModal
        isOpen={isReauthOpen}
        onClose={closeReauthModal}
        onSuccess={handleReauthSuccess}
      />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
