import { Link } from 'react-router';

export function Home() {
  return (
    <section data-settled>
      <h1>Bookshop</h1>
      <p>A tiny shop that exists to be tested. Five kinds of visitor, nine pages.</p>
      <p><Link to="/books">Browse the books</Link></p>
    </section>
  );
}
