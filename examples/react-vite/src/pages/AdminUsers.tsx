import { get } from '../api';
import type { User } from '../domain/orders';
import { useLoad } from '../useLoad';

export function AdminUsers() {
  const { data } = useLoad(() => get<User[]>('/api/users'), []);
  if (!data) return <p>Loading…</p>;
  return (
    <section data-settled>
      <h1>Users</h1>
      <table>
        <thead><tr><th>User</th><th>Name</th><th>Role</th></tr></thead>
        <tbody>{data.map((u) => <tr key={u.userName}><td>{u.userName}</td><td>{u.displayName}</td><td>{u.role}</td></tr>)}</tbody>
      </table>
    </section>
  );
}
