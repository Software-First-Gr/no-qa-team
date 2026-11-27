import { StrictMode, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { AuthProvider, Guard, useAuth } from './auth';
import { navFor } from './domain/orders';
import { pages } from './routes';
import './style.css';

/** Any render crash shows .e2e-error, which the access matrix counts as Broken. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="banner e2e-error" role="alert" data-settled><h1>Something went wrong</h1><p>{this.state.error.message}</p></div>;
  }
}

function Layout() {
  const { user, signOut } = useAuth();
  return (
    <>
      <nav>
        <Link to="/">Bookshop</Link>
        {navFor(user).map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
        <span className="who">
          {user ? <>{user.displayName} <button onClick={signOut}>Sign out</button></> : <Link to="/login">Sign in</Link>}
        </span>
      </nav>
      <main>
        <ErrorBoundary>
          <Routes>
            {pages.map((p) => <Route key={p.path} path={p.path} element={<Guard access={p.access}>{p.element}</Guard>} />)}
          </Routes>
        </ErrorBoundary>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Layout />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
