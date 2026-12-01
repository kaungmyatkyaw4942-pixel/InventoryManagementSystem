import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  ShoppingCart,
  RefreshCw,
  PackageSearch,
  Calculator,
  CalendarDays,
  BarChart3,
  UserCog,
  LogOut,
  Menu,
  X,
  Boxes,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const useCaseLinks = [
  { to: '/add-product', label: 'Add New Product', icon: PlusCircle },
  { to: '/sale', label: 'Sale', icon: ShoppingCart },
  { to: '/update-inventory', label: 'Update Inventory', icon: RefreshCw },
  { to: '/inventory', label: 'See Inventory', icon: PackageSearch },
  { to: '/profit', label: 'Calculate Profit', icon: Calculator },
  { to: '/monthly-report', label: 'Monthly Report', icon: CalendarDays },
  { to: '/yearly-report', label: 'Yearly Report', icon: BarChart3 },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-yellow-200/80 p-4 text-zinc-950 border-r-4 border-red-600">
      <div>
        <div className="mb-6 flex items-center gap-3 rounded-xl border-2 border-zinc-950 bg-yellow-50 p-3 shadow-[3px_3px_0px_0px_#dc2626]">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-600 text-yellow-50">
            <Boxes className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-sm font-black uppercase tracking-tight text-red-700">
              Inventory System
            </h1>
            <p className="text-xs font-semibold text-zinc-950">Use Case Portal</p>
          </div>
        </div>

        <p className="mb-2 px-2 text-xs font-extrabold uppercase tracking-wider text-red-800">
          Use Cases (1 Page Each)
        </p>
        <nav className="space-y-1.5">
          {useCaseLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg border-2 px-3 py-2.5 text-sm font-bold transition ${
                    isActive
                      ? 'border-zinc-950 bg-red-600 text-yellow-50 shadow-[3px_3px_0px_0px_#09090b]'
                      : 'border-transparent bg-yellow-100/80 text-zinc-950 hover:border-red-600 hover:bg-yellow-50'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {user?.role === 'admin' && (
          <div className="mt-6">
            <p className="mb-2 px-2 text-xs font-extrabold uppercase tracking-wider text-red-800">
              Admin Control
            </p>
            <NavLink
              to="/admin/accounts"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg border-2 px-3 py-2.5 text-sm font-bold transition ${
                  isActive
                    ? 'border-zinc-950 bg-red-600 text-yellow-50 shadow-[3px_3px_0px_0px_#09090b]'
                    : 'border-red-600 bg-yellow-50 text-red-700 hover:bg-red-600 hover:text-yellow-50'
                }`
              }
            >
              <UserCog className="h-4 w-4 shrink-0" />
              <span>Manage Accounts</span>
            </NavLink>
          </div>
        )}
      </div>

      <div className="mt-6 rounded-xl border-2 border-zinc-950 bg-yellow-50 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-zinc-950">{user?.full_name}</p>
            <p className="truncate text-xs font-bold text-red-700">
              @{user?.username} · {user?.role.toUpperCase()}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-zinc-950 bg-red-600 px-3 py-2 text-xs font-extrabold uppercase tracking-wide text-yellow-50 transition hover:bg-red-700 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-yellow-100 text-zinc-950">
      {/* Desktop Sidebar */}
      <aside className="hidden w-68 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile Topbar + Drawer */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center justify-between border-b-4 border-red-600 bg-yellow-200/80 px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2">
            <Boxes className="h-6 w-6 text-red-700" />
            <span className="text-base font-black text-zinc-950">Inventory System</span>
          </div>
          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg border-2 border-zinc-950 bg-red-600 p-2 text-yellow-50 cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div className="w-72">{navContent}</div>
            <div
              className="flex-1 bg-zinc-950/50"
              onClick={() => setMobileOpen(false)}
            />
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
