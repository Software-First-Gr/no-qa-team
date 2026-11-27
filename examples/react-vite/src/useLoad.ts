import { useEffect, useState } from 'react';
import { HttpError } from './api';

/** Loads once; `missing` is true for a 404 (or a record that is not yours, which the API also reports as 404). */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; missing?: boolean; error?: Error }>({});
  useEffect(() => {
    let live = true;
    setState({});
    load().then(
      (data) => live && setState({ data }),
      (e: unknown) => live && setState(e instanceof HttpError && e.status === 404 ? { missing: true } : { error: e as Error }),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  if (state.error) throw state.error; // to the ErrorBoundary
  return state;
}
