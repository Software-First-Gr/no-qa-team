// The demo shop's data. Every user's password is DEMO_PASSWORD.
// Tests import the ids from here instead of hard-coding them.

export const DEMO_PASSWORD = 'bookshop-demo';

export const users = [
  { userName: 'ana', displayName: 'Ana (customer)', role: 'customer' },
  { userName: 'ben', displayName: 'Ben (customer)', role: 'customer' },
  { userName: 'sam', displayName: 'Sam (staff)', role: 'staff' },
  { userName: 'ada', displayName: 'Ada (admin)', role: 'admin' },
];

export const books = [
  { id: 1, title: 'The Pragmatic Tester', author: 'R. Lane', price: 32 },
  { id: 2, title: 'Matrices for Mortals', author: 'K. Ito', price: 24.5 },
  { id: 3, title: 'Release, Not Debug', author: 'M. Okafor', price: 18 },
  { id: 4, title: 'Who May See This?', author: 'J. Varga', price: 41 },
];

export const ANAS_ORDER = 1001;
export const BENS_ORDER = 1002;
export const FIRST_BOOK = 1;

export const orders = [
  { id: ANAS_ORDER, customer: 'ana', placedOn: '2026-11-02', status: 'placed', lines: [{ bookId: 1, title: books[0].title, quantity: 1, unitPrice: 32 }, { bookId: 4, title: books[3].title, quantity: 1, unitPrice: 41 }] },
  { id: BENS_ORDER, customer: 'ben', placedOn: '2026-11-09', status: 'placed', lines: [{ bookId: 3, title: books[2].title, quantity: 2, unitPrice: 18 }] },
];
