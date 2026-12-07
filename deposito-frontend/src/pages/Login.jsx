import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Moon, Sun, AlertCircle } from 'lucide-react';
import { api } from '../api';
import { useTheme } from '../hooks/useTheme';
import { STORE_NAME, STORE_SUBTITLE, STORE_SLOGAN } from '../utils/format';

export default function Login() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slowWarning, setSlowWarning] = useState(false);

  const existingToken = localStorage.getItem('@Deposito:token');

  useEffect(() => {
    if (!isSubmitting) return undefined;
    const timer = setTimeout(() => setSlowWarning(true), 4000);
    return () => clearTimeout(timer);
  }, [isSubmitting]);

  if (existingToken) {
    return <Navigate to="/" replace />;
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSlowWarning(false);
    setIsSubmitting(true);

    try {
      const response = await api.post('/login', {
        email: email.trim(),
        password,
      });

      const { token, user } = response.data;
      localStorage.setItem('@Deposito:token', token);
      localStorage.setItem('@Deposito:user', JSON.stringify(user));

      navigate('/', { replace: true });
    } catch (error) {
      const msg =
        error?.response?.data?.error ||
        'Não foi possível entrar. Verifique seu e-mail, senha ou conexão com o servidor.';
      setErrorMessage(msg);
      setPassword('');
    } finally {
      setIsSubmitting(false);
      setSlowWarning(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-8 text-foreground">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
        className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-foreground transition-colors hover:bg-surface-subtle"
      >
        {theme === 'dark' ? (
          <Sun className="h-5 w-5 text-warning" aria-hidden="true" />
        ) : (
          <Moon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        )}
      </button>

      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <div className="mb-7 flex flex-col items-center text-center">
          <img
            src="/joker-logo.png"
            alt={`Logo ${STORE_NAME} ${STORE_SUBTITLE}`}
            className="mb-4 h-28 w-28 rounded-2xl border-2 border-brand-gold/50 bg-[#0A0A0C] object-cover shadow-md"
          />
          <h1 className="font-heading text-2xl font-bold text-foreground">
            {STORE_NAME} · {STORE_SUBTITLE}
          </h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-brand-gold">
            {STORE_SLOGAN}
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-3 text-sm font-medium text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-foreground">
              E-mail do Operador
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="operador@joker.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={isSubmitting}
              className="w-full rounded-lg border border-border bg-bg px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-foreground">
              Senha
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Digite sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isSubmitting}
                className="w-full rounded-lg border border-border bg-bg py-2.5 pl-3.5 pr-11 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-primary focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Entrando...</span>
              </>
            ) : (
              <span>Entrar no Balcão</span>
            )}
          </button>

          {slowWarning && (
            <p role="status" className="text-center text-xs text-muted-foreground">
              Conectando ao servidor... O primeiro acesso após inatividade pode levar alguns segundos.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}