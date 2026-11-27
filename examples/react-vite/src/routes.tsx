import type { ReactNode } from 'react';
import type { Access } from './auth';
import { Home } from './pages/Home';
import { Books, BookDetail } from './pages/Books';
import { Login, Denied, NotFound } from './pages/Account';
import { MyOrders, OrderDetail, StaffOrders } from './pages/Orders';
import { AdminUsers } from './pages/AdminUsers';

export interface PageDef { path: string; element: ReactNode; access: Access }

/**
 * Every page the app has. The access-matrix inventory test reads the PATHS from
 * here; it deliberately ignores `access`, because the spec lives in
 * e2e/access-matrix.ts and must not be copied from the code it checks.
 */
export const pages: PageDef[] = [
  { path: '/', element: <Home />, access: 'public' },
  { path: '/books', element: <Books />, access: 'public' },
  { path: '/books/:id', element: <BookDetail />, access: 'public' },
  { path: '/login', element: <Login />, access: 'public' },
  { path: '/denied', element: <Denied />, access: 'public' },
  { path: '/account/orders', element: <MyOrders />, access: ['customer'] },
  { path: '/orders/:id', element: <OrderDetail />, access: 'signed-in' },
  { path: '/staff/orders', element: <StaffOrders />, access: ['staff', 'admin'] },
  { path: '/admin/users', element: <AdminUsers />, access: ['admin'] },
  { path: '*', element: <NotFound />, access: 'public' },
];
