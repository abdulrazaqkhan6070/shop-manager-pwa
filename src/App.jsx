import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Dashboard from './pages/Dashboard.jsx'
import ComingSoon from './pages/ComingSoon.jsx'
import Login from './pages/Login.jsx'
import Admin from './pages/Admin.jsx'
import Products from './pages/Products.jsx'
import Customers from './pages/Customers.jsx'
import CustomerLedger from './pages/CustomerLedger.jsx'
import Sales from './pages/Sales.jsx'
import Credit from './pages/Credit.jsx'
import Expenses from './pages/Expenses.jsx'
import Reports from './pages/Reports.jsx'

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<Login />} />

      {/* Developer only: add and manage shops */}
      <Route element={<ProtectedRoute adminOnly />}>
        <Route path="/admin" element={<Admin />} />
      </Route>

      {/* Shop pages: signed-in users of an active shop only */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="sales" element={<Sales />} />
          <Route path="products" element={<Products />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:customerId" element={<CustomerLedger />} />
          <Route path="credit" element={<Credit />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="reports" element={<Reports />} />
          <Route
            path="settings"
            element={<ComingSoon title="Settings" phase="a later phase" text="Shop details and account settings." />}
          />
          <Route
            path="*"
            element={<ComingSoon title="Page not found" phase="—" text="Use the menu to go back to a page." />}
          />
        </Route>
      </Route>
    </Routes>
  )
}