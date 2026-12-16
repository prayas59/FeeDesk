'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../lib/api';
import { Brand, Icon } from './icons';
import { useSession } from './session';
import { Field, Form, Notice } from './ui';

export function AuthScreen({ change = false }: { change?: boolean }) {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.loading) return;
    if (!change && session.user)
      router.replace(
        session.user.mustChangePassword ? '/change-password' : '/workspace',
      );
    if (change && !session.user) router.replace('/login');
    if (change && session.user && !session.user.mustChangePassword) return;
  }, [change, session.loading, session.user, router]);

  return (
    <main className="auth-layout">
      <section className="auth-main">
        <Brand />
        <div className="auth-form">
          <div className="eyebrow">Secure workspace</div>
          <h1>{change ? 'Change your password' : 'Welcome back'}</h1>
          <p className="muted">
            {change
              ? 'Choose a unique password to secure your account.'
              : 'Sign in to your FeeDesk account to continue.'}
          </p>
          {session.loading ? (
            <div className="loading">Checking session…</div>
          ) : (
            <Form
              submit={change ? 'Update password' : 'Sign in'}
              onSubmit={async (data) => {
                if (change) {
                  if (data.get('newPassword') !== data.get('confirm'))
                    throw new Error('New passwords do not match');
                  await api('/auth/change-password', {
                    method: 'POST',
                    body: {
                      currentPassword: data.get('currentPassword'),
                      newPassword: data.get('newPassword'),
                    },
                  });
                } else {
                  await api('/auth/login', {
                    method: 'POST',
                    body: {
                      email: data.get('email'),
                      password: data.get('password'),
                    },
                  });
                }
                const user = await session.refresh();
                if (!user) throw new Error('Could not establish a session');
                router.replace(
                  user.mustChangePassword ? '/change-password' : '/workspace',
                );
              }}
            >
              {change ? (
                <>
                  <Field label="Current password">
                    <input
                      name="currentPassword"
                      type="password"
                      autoComplete="current-password"
                      required
                    />
                  </Field>
                  <Field label="New password" hint="Use 12–128 characters.">
                    <input
                      name="newPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={12}
                      maxLength={128}
                      required
                    />
                  </Field>
                  <Field label="Confirm new password">
                    <input
                      name="confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                    />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Email address">
                    <input
                      name="email"
                      type="email"
                      autoComplete="username"
                      placeholder="you@school.edu"
                      required
                    />
                  </Field>
                  <Field label="Password">
                    <input
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                    />
                  </Field>
                </>
              )}
            </Form>
          )}
          {change && session.user && !session.user.mustChangePassword && (
            <Notice>
              Your account is signed in. You can update your password here.
            </Notice>
          )}
        </div>
        <footer className="auth-footer">
          <Icon name="shield" /> Secure school fee management
        </footer>
      </section>
      <aside className="auth-art" aria-label="FeeDesk overview">
        <div className="art-content">
          <div className="art-tag">
            <span /> School finance workspace
          </div>
          <h2>Every fee, in focus.</h2>
          <p>
            Manage invoices, collections and school records in one secure
            workspace.
          </p>
          <div className="art-card">
            <div className="art-card-title">
              <span className="art-icon">
                <Icon name="chart" />
              </span>
              <div>
                <strong>Collection overview</strong>
                <small>School workspace</small>
              </div>
            </div>
            <div className="art-bars" aria-hidden="true">
              {[32, 52, 43, 70, 57, 84, 66, 95, 78, 100].map((h, i) => (
                <i key={i} style={{ height: `${h}%` }} />
              ))}
            </div>
            <div className="art-card-bottom">
              <Icon name="shield" /> Tenant-separated records
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
