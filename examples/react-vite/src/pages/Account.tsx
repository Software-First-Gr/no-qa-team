import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth';

export function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [failed, setFailed] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      await signIn(String(form.get('userName')), String(form.get('password')));
      // Only local return addresses: never bounce a signed-in user to another site.
      const back = params.get('returnUrl');
      navigate(back && back.startsWith('/') && !back.startsWith('//') ? back : '/', { replace: true });
    } catch {
      setFailed(true);
    }
  }

  return (
    <section data-settled>
      <h1>Sign in</h1>
      {failed && <p className="banner" role="alert">Wrong user name or password.</p>}
      <form onSubmit={submit}>
        <label htmlFor="username">User name</label>
        <input id="username" name="userName" autoComplete="username" />
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" />
        <div><button type="submit">Sign in</button></div>
      </form>
      <p className="hint">Demo users: ana and ben (customers), sam (staff), ada (admin). Password: bookshop-demo</p>
    </section>
  );
}

export function Denied() {
  return <section data-settled><h1>Not allowed</h1><p>You are signed in, but this page is not for your role.</p></section>;
}

/** The access matrix looks for .e2e-not-found to tell "not found" from "opens". */
export function NotFound({ message }: { message?: string }) {
  return <section className="e2e-not-found" data-settled><h1>Not found</h1><p>{message ?? 'There is nothing here.'}</p></section>;
}
