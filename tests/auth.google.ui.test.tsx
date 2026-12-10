// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '../src/contexts/AppContext';
import { LoginPage, RegisterPage } from '../src/pages/auth/AuthPages';
import { setAppLanguage } from '../src/i18n';

const firebase = vi.hoisted(() => ({ popup: vi.fn(), configError: null as string | null }));
vi.mock('../src/lib/firebase', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/lib/firebase')>(),
  get firebaseWebConfigError() { return firebase.configError; },
  signInWithGoogleFirebase: firebase.popup,
}));

const adminError = 'Google Sign-In requires Firebase Admin credentials on the RePlate server.';
let firebaseConfigured: boolean;
let registered: Record<string, unknown> | undefined;
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

beforeEach(() => {
  setAppLanguage('en');
  localStorage.clear();
  firebaseConfigured = true;
  registered = undefined;
  firebase.configError = null;
  firebase.popup.mockResolvedValue({ idToken: 'test-google-id-token', email: 'visitor@example.test', displayName: 'Google Visitor' });
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => {
    switch (url) {
      case '/api/health': return reply(200, { firebaseConfigured, firebaseAuthError: firebaseConfigured ? undefined : adminError });
      case '/api/auth/demo-accounts': return reply(200, { demoModeEnabled: false, accounts: [] });
      case '/api/notifications': return reply(200, { unreadCount: 0 });
      case '/api/auth/google': return reply(409, { code: 'REGISTRATION_REQUIRED' });
      case '/api/auth/register':
        registered = JSON.parse(String(options?.body));
        return reply(201, { token: 'replate-session', user: { role: registered?.role, preferredLanguage: 'en' } });
      default: throw new Error(`Unexpected request ${url}`);
    }
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  firebase.popup.mockReset();
});

function open(path: string) {
  render(<MemoryRouter initialEntries={[path]}><AppProvider><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/volunteer/dashboard" element={<h1>Volunteer dashboard</h1>} />
  </Routes></AppProvider></MemoryRouter>);
}

async function continueWithGoogle() {
  const button = screen.getByRole('button', { name: 'Continue with Google' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

it.each(['/login', '/register'])('shows a visible Google button and the Admin setup error on %s', async (path) => {
  firebaseConfigured = false;
  open(path);
  await continueWithGoogle();
  expect(screen.getByRole('alert')).toHaveTextContent(adminError);
  expect(firebase.popup).not.toHaveBeenCalled();
});

it('explains an unauthorized Firebase hostname without showing the provider error text', async () => {
  firebase.popup.mockRejectedValueOnce({ code: 'auth/unauthorized-domain', message: 'internal provider details' });
  open('/login');
  await continueWithGoogle();
  expect(await screen.findByRole('alert')).toHaveTextContent('Authorized domains');
  expect(screen.queryByText('internal provider details')).not.toBeInTheDocument();
});

it.each(['/login', '/register'])('sends a new Google user from %s through the role wizard and creates a RePlate session', async (path) => {
  open(path);
  await continueWithGoogle();
  await screen.findByText('Continue registration as visitor@example.test.');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.queryByRole('button', { name: /administrator/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /volunteer/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByLabelText(/^Email/)).toHaveValue('visitor@example.test');
  expect(screen.getByLabelText(/^Email/)).toHaveAttribute('readonly');
  expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.change(screen.getByLabelText(/neighbourhood|general area/i), { target: { value: 'Colombo 03' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Complete Registration' }));
  await screen.findByRole('heading', { name: 'Volunteer dashboard' });
  expect(registered).toMatchObject({ role: 'volunteer', idToken: 'test-google-id-token', consentAccepted: true });
  expect(registered).not.toHaveProperty('email');
  expect(registered).not.toHaveProperty('password');
  expect(localStorage.getItem('replate_auth_token')).toBe('replate-session');
});
