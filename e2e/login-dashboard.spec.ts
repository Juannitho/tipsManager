/**
 * E2E tests: Login → Dashboard flow
 * Validates: Requirements 1.1, 1.2
 *
 * These tests mock Supabase Auth API calls via page.route() so they run
 * without a live backend. The Supabase JS client reads its URL from the
 * VITE_SUPABASE_URL env var; we intercept all requests to that origin.
 *
 * Auth flow summary:
 *  - AuthProvider calls supabase.auth.onAuthStateChange on mount.
 *    The JS client fires the callback immediately with the session stored
 *    in localStorage (key: `sb-<ref>-auth-token`).
 *  - On sign-in, the client POSTs to /auth/v1/token?grant_type=password.
 *  - After a session is established, AuthProvider fetches the user's role
 *    from /rest/v1/profiles.
 *  - Dashboard data is fetched from /rest/v1/* endpoints.
 */

import { test, expect, type Page, type Route } from '@playwright/test'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Matches any Supabase project URL pattern used in tests */
const SUPABASE_URL_PATTERN = '**/auth/v1/**'
const SUPABASE_REST_PATTERN = '**/rest/v1/**'

/** localStorage key used by the Supabase JS client (v2) */
const STORAGE_KEY_PATTERN = /^sb-.+-auth-token$/

// A minimal fake session that satisfies the Supabase Session type shape
const FAKE_USER = {
  id: 'test-user-id-00000000',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'admin@example.com',
  email_confirmed_at: '2024-01-01T00:00:00.000Z',
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: 'Test Admin' },
  identities: [],
}

const FAKE_SESSION = {
  access_token: 'fake-access-token',
  refresh_token: 'fake-refresh-token',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: 'bearer',
  user: FAKE_USER,
}

// Supabase JS v2 stores the session under a key derived from the project ref.
// Since the app uses VITE_SUPABASE_URL which is unknown at test time, we use
// a wildcard approach: inject the session via page.addInitScript so it is
// available before any JS runs.
const FAKE_SESSION_JSON = JSON.stringify(FAKE_SESSION)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Seed localStorage with a valid fake session so AuthProvider initialises
 * as authenticated without any network call.
 *
 * The Supabase JS client (v2) stores the session under the key
 * `sb-<projectRef>-auth-token`. Because the project ref is derived from the
 * URL at runtime, we inject a script that intercepts localStorage.setItem
 * and also pre-populates any key matching the pattern.
 */
async function seedAuthSession(page: Page) {
  await page.addInitScript((sessionJson: string) => {
    // Override localStorage so the Supabase client finds the session
    // regardless of the dynamic key name.
    const originalGetItem = Storage.prototype.getItem
    Storage.prototype.getItem = function (key: string) {
      if (/^sb-.+-auth-token$/.test(key)) {
        return sessionJson
      }
      return originalGetItem.call(this, key)
    }
  }, FAKE_SESSION_JSON)
}

/**
 * Mock the Supabase REST /profiles endpoint so AuthProvider can resolve
 * the user's role after a session is established.
 */
async function mockProfilesEndpoint(page: Page, role: 'admin' | 'manager' = 'admin') {
  await page.route('**/rest/v1/profiles**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: FAKE_USER.id, role }]),
    })
  })
}

/**
 * Mock all Supabase REST data endpoints (dashboard queries etc.) with empty
 * arrays so the dashboard renders without errors.
 *
 * The dashboard service uses `{ count: 'exact', head: true }` which sends
 * HEAD requests. Supabase returns the count via the `Content-Range` header
 * (e.g. `Content-Range: 0-0/0`). We handle both HEAD and GET here.
 * EXCEPT profiles endpoint (which has its own specific mock)
 */
async function mockRestEndpoints(page: Page) {
  await page.route('**/rest/v1/**', (route: Route) => {
    // Don't intercept profiles endpoint - let the specific mock handle it
    if (route.request().url().includes('/profiles')) {
      return route.fallback()
    }
    
    const method = route.request().method()
    if (method === 'HEAD') {
      route.fulfill({
        status: 200,
        headers: {
          'Content-Range': '0-0/0',
          'Content-Type': 'application/json',
        },
        body: '',
      })
    } else {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    }
  })
}

/**
 * Mock the Supabase Auth token endpoint (sign-in).
 * Pass `success: false` to simulate invalid credentials.
 */
async function mockSignIn(page: Page, success: boolean) {
  await page.route('**/auth/v1/token**', (route: Route) => {
    if (success) {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(FAKE_SESSION),
      })
    } else {
      route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'invalid_grant',
          error_description: 'Invalid login credentials',
        }),
      })
    }
  })
}

/**
 * Mock the Supabase Auth /user endpoint (called by onAuthStateChange when
 * there is no local session).
 */
async function mockAuthUser(page: Page, authenticated: boolean) {
  await page.route('**/auth/v1/user**', (route: Route) => {
    if (authenticated) {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(FAKE_USER),
      })
    } else {
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Invalid JWT' }),
      })
    }
  })
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

test.describe('Authentication & Dashboard flow', () => {
  // -------------------------------------------------------------------------
  // Requirement 1.2 — Redirect unauthenticated users to /login
  // -------------------------------------------------------------------------

  test('navigating to / without a session redirects to /login', async ({ page }) => {
    // No session seeded — Supabase client will have no stored token
    await mockAuthUser(page, false)
    await mockRestEndpoints(page)

    await page.goto('/')

    await expect(page).toHaveURL(/\/login/)
  })

  test('navigating to /employees without a session redirects to /login', async ({ page }) => {
    await mockAuthUser(page, false)
    await mockRestEndpoints(page)

    await page.goto('/employees')

    await expect(page).toHaveURL(/\/login/)
  })

  // -------------------------------------------------------------------------
  // Login page rendering
  // -------------------------------------------------------------------------

  test('login page renders email input, password input, and submit button', async ({ page }) => {
    await mockAuthUser(page, false)

    await page.goto('/login')

    await expect(page.locator('#email')).toBeVisible()
    await expect(page.locator('#password')).toBeVisible()
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
  })

  // -------------------------------------------------------------------------
  // Requirement 1.1 — Validation errors on empty form submission
  // -------------------------------------------------------------------------

  test('submitting empty form shows inline validation errors', async ({ page }) => {
    await mockAuthUser(page, false)

    await page.goto('/login')

    // Submit without filling in any fields
    await page.getByRole('button', { name: /sign in/i }).click()

    // React Hook Form + Zod should show inline errors
    await expect(page.getByText(/valid email/i)).toBeVisible()
    await expect(page.getByText(/password is required/i)).toBeVisible()
  })

  // -------------------------------------------------------------------------
  // Requirement 1.1 — Invalid credentials show error message
  // -------------------------------------------------------------------------

  test('submitting wrong credentials shows an error message', async ({ page }) => {
    await mockSignIn(page, false)
    await mockAuthUser(page, false)

    await page.goto('/login')

    await page.locator('#email').fill('wrong@example.com')
    await page.locator('#password').fill('wrongpassword')
    await page.getByRole('button', { name: /sign in/i }).click()

    // LoginPage renders authError inline (not a toast)
    await expect(
      page.getByText(/invalid login credentials/i)
    ).toBeVisible()
  })

  // -------------------------------------------------------------------------
  // Requirement 1.1 — Successful login navigates to dashboard
  // -------------------------------------------------------------------------

  test('successful login navigates to the dashboard', async ({ page }) => {
    // After sign-in succeeds, the Supabase client fires onAuthStateChange
    // with the new session. We mock the token endpoint and the subsequent
    // profile + data fetches.
    await mockSignIn(page, true)
    // After sign-in, the client may call /auth/v1/user to validate the token
    await mockAuthUser(page, true)
    await mockProfilesEndpoint(page, 'admin')
    await mockRestEndpoints(page)

    await page.goto('/login')

    await page.locator('#email').fill('admin@example.com')
    await page.locator('#password').fill('correctpassword')
    await page.getByRole('button', { name: /sign in/i }).click()

    // Should navigate away from /login to the dashboard (/)
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { timeout: 10_000 })
  })

  // -------------------------------------------------------------------------
  // Dashboard content visible after login
  // -------------------------------------------------------------------------

  test('dashboard shows expected content after login', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page, true)
    await mockProfilesEndpoint(page, 'admin')
    await mockRestEndpoints(page)

    await page.goto('/')

    // AppShell navigation should be visible
    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 10_000 })

    // Dashboard heading
    await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible()

    // Summary section (aria-label set in DashboardPage)
    await expect(page.getByRole('region', { name: /summary/i })).toBeVisible()

    // Quick actions section
    await expect(page.getByRole('region', { name: /quick actions/i })).toBeVisible()
  })

  // -------------------------------------------------------------------------
  // Logout redirects back to /login
  // -------------------------------------------------------------------------

  test('clicking logout redirects back to /login', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page, true)
    await mockProfilesEndpoint(page, 'admin')
    await mockRestEndpoints(page)

    // Mock the sign-out endpoint
    await page.route('**/auth/v1/logout**', (route: Route) => {
      route.fulfill({ status: 204, body: '' })
    })

    await page.goto('/')

    // Wait for the shell to render
    await expect(page.getByRole('button', { name: /logout/i }).first()).toBeVisible({
      timeout: 10_000,
    })

    await page.getByRole('button', { name: /logout/i }).first().click()

    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 })
  })
})
