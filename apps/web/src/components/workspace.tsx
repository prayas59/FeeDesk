'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { type Principal, type Role } from '../lib/api';
import { Brand, Icon, type IconName } from './icons';
import { useSession } from './session';
import { Notice } from './ui';
import { SchoolsView, StudentsView } from './people-views';
import { InvoiceDetailView, InvoicesView, GatewayView } from './invoice-views';
import {
  AuditView,
  DashboardView,
  PaymentsView,
  ReconciliationView,
  ReceiptView,
} from './report-views';

type Nav = { label: string; path: string; icon: IconName };
const navigation: Record<Role, Nav[]> = {
  platform_admin: [{ label: 'Schools', path: 'schools', icon: 'schools' }],
  school_admin: [
    { label: 'Overview', path: 'overview', icon: 'overview' },
    { label: 'Students & parents', path: 'students', icon: 'people' },
    { label: 'Invoices', path: 'invoices', icon: 'invoice' },
    { label: 'Payments', path: 'payments', icon: 'wallet' },
    { label: 'Reconciliation', path: 'reconciliation', icon: 'reconcile' },
    { label: 'Audit trail', path: 'audit', icon: 'audit' },
  ],
  parent: [
    { label: 'My invoices', path: 'invoices', icon: 'invoice' },
    { label: 'Payment history', path: 'payments', icon: 'wallet' },
  ],
};
const roleLabel: Record<Role, string> = {
  platform_admin: 'Platform Admin',
  school_admin: 'School Admin',
  parent: 'Parent',
};

export function Workspace({ section }: { section: string[] }) {
  const session = useSession();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (session.loading) return;
    if (!session.user) router.replace('/login');
    else if (session.user.mustChangePassword)
      router.replace('/change-password');
  }, [session.loading, session.user, router]);
  if (session.loading || !session.user || session.user.mustChangePassword)
    return <div className="loading">Opening workspace…</div>;
  const user = session.user;
  const nav = navigation[user.role];
  const current = section[0] ?? nav[0]!.path;
  const allowed =
    nav.some((item) => item.path === current) ||
    (user.role === 'parent' && current === 'gateway');
  const label =
    nav.find((item) => item.path === current)?.label ??
    (current === 'gateway' ? 'Mock gateway' : 'Workspace');
  const schoolId = user.schoolId ?? '';
  return (
    <div className="app-shell">
      {menu && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={`sidebar ${menu ? 'is-open' : ''}`}>
        <Brand />
        <div className="nav-caption">Workspace</div>
        <nav aria-label="Main navigation">
          {nav.map((item) => (
            <Link
              key={item.path}
              href={`/workspace/${item.path}`}
              onClick={() => setMenu(false)}
              className={`nav-link ${current === item.path ? 'active' : ''}`}
              aria-current={current === item.path ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="role-badge">
            <Icon name="shield" />
            {roleLabel[user.role]}
          </div>
          {user.role === 'school_admin' && (
            <div className="sidebar-email">
              Signed in as
              <br />
              {user.email}
            </div>
          )}
          <Link
            className="nav-link"
            href="/change-password"
            onClick={() => setMenu(false)}
          >
            <Icon name="shield" /> Change password
          </Link>
          <button
            className="nav-link logout"
            onClick={() => void session.logout()}
          >
            <Icon name="logout" />
            Sign out
          </button>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMenu(true)}
          >
            <Icon name="menu" />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <Icon name="chevron" />
            <strong>{label}</strong>
          </div>
          <div className="top-role">
            <span className="avatar">{user.role === 'parent' ? 'P' : 'A'}</span>
            <span className="role-label">{roleLabel[user.role]}</span>
            {user.role === 'school_admin' && (
              <span className="account-email">{user.email}</span>
            )}
          </div>
        </header>
        <main className="content">
          {!allowed ? (
            <Notice error>This page is unavailable for your role.</Notice>
          ) : (
            renderView(current, section[1], user, schoolId)
          )}
        </main>
      </div>
    </div>
  );
}

function renderView(
  section: string,
  id: string | undefined,
  user: Principal,
  schoolId: string,
) {
  switch (section) {
    case 'schools':
      return <SchoolsView id={id} />;
    case 'overview':
      return <DashboardView schoolId={schoolId} />;
    case 'students':
      return <StudentsView schoolId={schoolId} />;
    case 'invoices':
      return id ? (
        <InvoiceDetailView id={id} user={user} />
      ) : (
        <InvoicesView user={user} />
      );
    case 'gateway':
      return id ? <GatewayView id={id} user={user} /> : null;
    case 'payments':
      return id ? (
        <ReceiptView id={id} schoolId={schoolId} />
      ) : (
        <PaymentsView user={user} />
      );
    case 'reconciliation':
      return <ReconciliationView schoolId={schoolId} />;
    case 'audit':
      return <AuditView schoolId={schoolId} />;
    default:
      return null;
  }
}
