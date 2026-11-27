import { Link, useParams } from 'react-router';
import { get } from '../api';
import { euro, type Book } from '../domain/orders';
import { useLoad } from '../useLoad';
import { NotFound } from './Account';

export function Books() {
  const { data } = useLoad(() => get<Book[]>('/api/books'), []);
  if (!data) return <p>Loading…</p>;
  return (
    <section data-settled>
      <h1>Books</h1>
      <table>
        <thead><tr><th>Title</th><th>Author</th><th>Price</th></tr></thead>
        <tbody>{data.map((b) => <tr key={b.id}><td><Link to={`/books/${b.id}`}>{b.title}</Link></td><td>{b.author}</td><td>{euro(b.price)}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

export function BookDetail() {
  const { id } = useParams();
  const { data, missing } = useLoad(() => get<Book>(`/api/books/${id}`), [id]);
  if (missing) return <NotFound message="No such book." />;
  if (!data) return <p>Loading…</p>;
  return <section data-settled><h1>{data.title}</h1><p>by {data.author} · {euro(data.price)}</p></section>;
}
