import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../api';
import { useAuth } from '../AuthContext';

export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  // A última página pode ter sido uma área administrativa (por exemplo, ao sair
  // do admin). Cliente comum não pode voltar para lá; nesse caso vai ao catálogo.
  function destinoAposLogin(role: string | undefined) {
    return from.startsWith('/admin') && role !== 'ADMIN' ? '/' : from;
  }

  if (user) return <Navigate to={destinoAposLogin(user.role)} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const logged = await login(email, password);
      navigate(destinoAposLogin(logged.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Não foi possível entrar.');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo() {
    setEmail('cliente@demo.com');
    setPassword('Senha@123');
    setError(null);
  }

  function fillAdminDemo() {
    setEmail('admin@demo.com');
    setPassword('Admin@123');
    setError(null);
  }

  return (
    <div className="login-page">
      <section className="login-hero">
        <div className="login-hero__brand">GameStore</div>
        <h1>
          Sua próxima aventura
          <br />
          começa aqui.
        </h1>
        <p>
          Os maiores lançamentos para PlayStation, Xbox e Nintendo Switch, com entrega para todo o
          Brasil.
        </p>
        <ul className="login-hero__list">
          <li>Carrinho e checkout em poucos passos</li>
          <li>Pagamento com vários cartões e cupons</li>
          <li>Cupom de troca gerado automaticamente</li>
        </ul>
      </section>

      <section className="login-card">
        <h2>Entrar na conta</h2>
        <p className="muted">Acesse para montar seu carrinho e finalizar compras.</p>

        <form onSubmit={handleSubmit} className="form-stack">
          <label className="field">
            <span>E-mail</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@email.com"
              autoComplete="email"
              required
              data-testid="login-email"
            />
          </label>
          <label className="field">
            <span>Senha</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Sua senha"
              autoComplete="current-password"
              required
              data-testid="login-password"
            />
          </label>

          {error && (
            <p className="alert alert--error" data-testid="login-error">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting} data-testid="login-submit">
            {submitting ? 'Entrando…' : 'Entrar'}
          </button>
        </form>

        <div className="demo-box">
          <div>
            <strong>Conta de demonstração</strong>
            <span>cliente@demo.com · Senha@123</span>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={fillDemo}>
            Preencher
          </button>
        </div>

        <div className="demo-box">
          <div>
            <strong>Conta administrativa</strong>
            <span>admin@demo.com · Admin@123</span>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={fillAdminDemo}
            data-testid="login-fill-admin"
          >
            Usar administrador
          </button>
        </div>
      </section>
    </div>
  );
}
