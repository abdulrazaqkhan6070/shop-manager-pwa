import { LayoutDashboard, Package, Users, ReceiptText, Wallet, BarChart3, Banknote, Settings } from 'lucide-react'

export const NAV_ITEMS = [
  { to: '/',          label: 'Home',      icon: LayoutDashboard, mobile: true },
  { to: '/sales',     label: 'Sales',     icon: ReceiptText,     mobile: true },
  { to: '/products',  label: 'Products',  icon: Package,         mobile: true },
  { to: '/customers', label: 'Customers', icon: Users,           mobile: true },
  { to: '/credit',    label: 'Credit',    icon: Wallet,          mobile: true },
  { to: '/reports',   label: 'Reports',   icon: BarChart3,       mobile: true },
  { to: '/expenses',  label: 'Expenses',  icon: Banknote,        mobile: false },
  { to: '/settings',  label: 'Settings',  icon: Settings,        mobile: false },
]