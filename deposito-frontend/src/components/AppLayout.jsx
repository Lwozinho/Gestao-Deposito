import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShoppingCart,
  Package,
  BarChart3,
  Sun,
  Moon,
  LogOut,
  User,
} from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { getStoredUser, STORE_NAME, STORE_SUBTITLE } from '../utils/format';

const NAV_ITEMS = [
  { to: '/', label: 'Frente de Caixa', shortLabel: 'PDV', icon: ShoppingCart, end: true },
  { to: '/estoque', label: 'Estoque & Compras', shortLabel: 'Estoque', icon: Package, end: false },
  { to: '/dashboard', label: 'Painel Financeiro', shortLabel: 'Financeiro', icon: BarChart3, end: false },
];

export default function AppLayout() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const user = getStoredUser();

  const handleLogout = () => {
    localStorage.removeItem('@Deposito:token');
    localStorage.removeItem('@Deposito:user');
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg text-foreground flex flex-col lg:flex-row">
      {/* Sidebar Desktop (>= 1024px) */}
      <aside className="no-print hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center gap-3 border-b border-border px-4 py-4">
          <img
            src="/joker-logo.png"
            alt={`Logo ${STORE_NAME}`}
            className="h-12 w-12 shrink-0 rounded-xl border border-brand-gold/40 bg-[#0A0A0C] object-cover"
          />
          <div className="min-w-0">
            <p className="font-heading text-lg font-bold leading-tight text-foreground truncate">
              {STORE_NAME}
            </p>
            <p className="text-xs font-semibold text-brand-gold truncate">{STORE_SUBTITLE}</p>
          </div>
        </div>

        <nav aria-label="Menu principal" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary'
                    : 'text-muted-foreground hover:bg-surface-subtle hover:text-foreground'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          <div className="flex items-center gap-2.5 rounded-lg bg-surface-subtle px-3 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-foreground">
              <User className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-foreground">
                {user?.name || 'Operador'}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user?.email || 'Balcão ativo'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface-subtle"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4 text-warning" aria-hidden="true" />
                  <span>Claro</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Escuro</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair do sistema"
              className="flex items-center justify-center gap-1.5 rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs font-semibold text-danger transition-colors hover:bg-danger hover:text-on-danger"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Topbar Mobile / Tablet (< 1024px) */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface px-4 py-2.5 lg:hidden">
        <div className="flex items-center gap-2.5">
          <img
            src="/joker-logo.png"
            alt={`Logo ${STORE_NAME}`}
            className="h-9 w-9 shrink-0 rounded-lg border border-brand-gold/40 bg-[#0A0A0C] object-cover"
          />
          <div>
            <p className="font-heading text-base font-bold leading-none text-foreground">
              {STORE_NAME}
            </p>
            <p className="text-[11px] font-medium text-brand-gold">{STORE_SUBTITLE}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface-subtle text-foreground"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-warning" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sair do sistema"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-danger/30 bg-danger-bg text-danger"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 min-w-0 pb-20 lg:pb-6">
        <div className="mx-auto max-w-[1600px] p-4 lg:p-6">
          <Outlet />
        </div>
      </main>

      {/* Bottom Navigation Mobile / Tablet (< 1024px) */}
      <nav
        aria-label="Navegação móvel"
        className="no-print fixed bottom-0 left-0 right-0 z-30 grid grid-cols-3 border-t border-border bg-surface lg:hidden"
      >
        {NAV_ITEMS.map(({ to, shortLabel, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold transition-colors ${
                isActive ? 'text-accent' : 'text-muted-foreground'
              }`
            }
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span>{shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
