/**
 * E2E tests: Admin-only route access control
 * Validates: Requirements 1.4, 1.5
 *
 * Verifies that:
 *  - Admin users can access all admin-only routes without being redirected
 *  - Manager users are redirected to / when navigating to admin-only routes
 *  - Manager users can access non-admin routes freely
 *  - The AppShell sidebar shows admin nav links only to admin users
 *
 * All Supabase REST calls are intercepted via page.route() so these tests
 * run without a live backend.
 *
 * Admin-only routes (wrapped in AdminRoute):
 *   /employees, /employees/new, /employees/:id/edit
 *   /areas, /rates, /pay-periods/new, /audit
 *
 * Manager-accessible routes (not admin-only):
 *   /, /pay-periods, /pay-periods/:id, /history
 */

import { test, expect, type Page, type Route } from '@playwright/test'

// ---------------------------------------------------------------------------
// Shared fake data
// ---------------------------------------------------------------------------

const FAKE_USER = {
  id: 'test-user-id-00000000',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'user@example.com',
  email_confirmed_at: '2024-01-01T00:00:00.000Z',
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: 'Test User' },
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

const FAKE_SESSION_JSON = JSON.stringify(FAKE_SESSION)

// ---------------------------------------------------------------------------
// Helpers (mirrors the pattern from login-dashboard.spec.ts)
// ---------------------------------------------------------------------------

/**
 * Seed localStorage with a valid fake session so AuthProvider initialises
 * as authenticated without any network call.
 *
 * The Supabase JS client (v2) stores the session under the key
 * `sb-<projectRef>-auth-token`. We intercept localStorage.getItem so the
 * client finds the session regardless of the dynamic key name.
 */
async function seedAuthSession(page: Page) {
  await page.addInitScript((sessionJson: string) => {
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
async function mockProfilesEndpoint(page: Page, role: 'admin' | 'manager') {
  await page.route('**/rest/v1/profiles**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: FAKE_USER.id, role }]),
    })
  })
}

/**
 * Mock all Supabase REST data endpoints with empty arrays / HEAD responses
 * so pages render without errors regardless of which data they request.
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
 * Mock the Supabase Auth /user endpoint (called by onAuthStateChange when
 * there is no local session).
 */
async function mockAuthUser(page: Page, authenticated = true) {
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

/**
 * Set up all mocks needed for a standard authenticated session.
 */
async function setupAuthenticatedSession(page: Page, role: 'admin' | 'manager') {
  await seedAuthSession(page)
  await mockAuthUser(page)
  await mockProfilesEndpoint(page, role)
  await mockRestEndpoints(page)
}

// ---------------------------------------------------------------------------
// Test suite — Admin can access admin-only routes
// Validates: Requirement 1.4
// ---------------------------------------------------------------------------

test.describe('Admin role — full access to admin routes', () => {
  test('admin can access /employees without being redirected', async ({ page }) => {
    await setupAuthenticatedSession(page, 'admin')

    await page.goto('/employees')

    // Should remain on /employees (not redirected to /)
    await expect(page).toHaveURL(/\/employees/, { timeout: 10_000 })
    await expect(page).not.toHaveURL(/^\/?$/)
  })

  test('admin can access /areas without being redirected', async ({ page }) => {
    await setupAuthenticatedSession(page, 'admin')

    await page.goto('/areas')

    await expect(page).toHaveURL(/\/areas/, { timeout: 10_000 })
    await expect(page).not.toHaveURL(/^\/?$/)
  })

  test('admin can access /rates without being redirected', async ({ page }) => {
    await setupAuthenticatedSession(page, 'admin')

    await page.goto('/rates')

    await expect(page).toHaveURL(/\/rates/, { timeout: 10_000 })
    await expect(page).not.toHaveURL(/^\/?$/)
  })

  test('admin can access /audit without being redirected', async ({ page }) => {
    await setupAuthenticatedSession(page, 'admin')

    await page.goto('/audit')

    await expect(page).toHaveURL(/\/audit/, { timeout: 10_000 })
    await expect(page).not.toHaveURL(/^\/?$/)
  })
})

// ---------------------------------------------------------------------------
// Test suite — Manager is redirected from admin-only routes
// Validates: Requirement 1.5
// ---------------------------------------------------------------------------

test.describe('Manager role — redirected from admin-only routes', () => {
  test('manager navigating to /employees is redirected to /', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/employees')

    // AdminRoute redirects to / when role !== 'admin'
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { timeout: 10_000 })
  })

  test('manager navigating to /areas is redirected to /', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/areas')

    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { timeout: 10_000 })
  })

  test('manager navigating to /rates is redirected to /', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/rates')

    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { timeout: 10_000 })
  })

  test('manager navigating to /audit is redirected to /', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/audit')

    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { timeout: 10_000 })
  })
})

// ---------------------------------------------------------------------------
// Test suite — Manager can access non-admin routes
// Validates: Requirement 1.5
// ---------------------------------------------------------------------------

test.describe('Manager role — access to non-admin routes', () => {
  test('manager can access the dashboard (/) without being redirected', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/')

    // Should stay on the dashboard
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { timeout: 10_000 })
    await expect(page).not.toHaveURL(/\/login/)

    // Dashboard heading should be visible
    await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible({ timeout: 10_000 })
  })

  test('manager can access /pay-periods without being redirected', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/pay-periods')

    await expect(page).toHaveURL(/\/pay-periods/, { timeout: 10_000 })
    await expect(page).not.toHaveURL(/\/login/)
  })
})

// ---------------------------------------------------------------------------
// Test suite — AppShell sidebar navigation visibility
// Validates: Requirements 1.4, 1.5
// ---------------------------------------------------------------------------

test.describe('AppShell sidebar — nav link visibility by role', () => {
  const ADMIN_ONLY_LINKS = ['Employees', 'Areas', 'Rates', 'Audit']
  const SHARED_LINKS = ['Dashboard', 'Pay Periods', 'History']

  test('admin sees admin-only nav links in the sidebar', async ({ page }) => {
    await setupAuthenticatedSession(page, 'admin')

    await page.goto('/')

    // Wait for the shell to render
    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 10_000 })

    // All admin-only links should be present in the sidebar nav
    for (const label of ADMIN_ONLY_LINKS) {
      await expect(page.getByRole('navigation').getByRole('link', { name: label })).toBeVisible()
    }
  })

  test('admin sees shared nav links in the sidebar', async ({ page }) => {
    await setupAuthenticatedSession(page, 'admin')

    await page.goto('/')

    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 10_000 })

    for (const label of SHARED_LINKS) {
      await expect(page.getByRole('navigation').getByRole('link', { name: label })).toBeVisible()
    }
  })

  test('manager does NOT see admin-only nav links in the sidebar', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/')

    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 10_000 })

    // Admin-only links must not appear in the sidebar nav
    for (const label of ADMIN_ONLY_LINKS) {
      await expect(
        page.getByRole('navigation').getByRole('link', { name: label }),
      ).not.toBeVisible()
    }
  })

  test('manager sees shared nav links in the sidebar', async ({ page }) => {
    await setupAuthenticatedSession(page, 'manager')

    await page.goto('/')

    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 10_000 })

    for (const label of SHARED_LINKS) {
      await expect(page.getByRole('navigation').getByRole('link', { name: label })).toBeVisible()
    }
  })
})
