/**
 * E2E Bug Condition Exploration Test: Login Redirect After Successful Authentication
 * 
 * **Property 1: Bug Condition** - Login Redirect After Successful Authentication
 * **Validates: Requirements 2.1, 2.2, 2.3**
 * 
 * CRITICAL: This test MUST FAIL on unfixed code - failure confirms the bug exists.
 * DO NOT attempt to fix the test or the code when it fails.
 * 
 * This test encodes the expected behavior:
 * - When a SIGNED_IN event occurs with valid session, valid role (admin or manager),
 *   and current path is `/login`, the system SHOULD navigate to `/`
 * 
 * Bug Condition: isBugCondition(X) where:
 *   X.event = 'SIGNED_IN' AND
 *   X.session IS NOT NULL AND
 *   X.role IS NOT NULL AND
 *   X.role IN ['admin', 'manager'] AND
 *   X.currentPath = '/login'
 * 
 * Expected Behavior: FOR ALL X WHERE isBugCondition(X) DO
 *   result.navigatedTo = '/' AND
 *   result.statusUpdated = 'ready'
 * 
 * EXPECTED OUTCOME: Test FAILS (this is correct - it proves the bug exists)
 * Counterexample: "User remains on `/login` after successful authentication instead of being redirected to `/`"
 */

import { test, expect, type Page, type Route } from '@playwright/test'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FAKE_USER_ADMIN = {
  id: 'admin-user-id-00000000',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'admin@example.com',
  email_confirmed_at: '2024-01-01T00:00:00.000Z',
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: 'Admin User' },
  identities: [],
}

const FAKE_USER_MANAGER = {
  id: 'manager-user-id-00000000',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'manager@example.com',
  email_confirmed_at: '2024-01-01T00:00:00.000Z',
  created_at: '2024-01-01T00:00:00.000Z',
  updated_at: '2024-01-01T00:00:00.000Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: 'Manager User' },
  identities: [],
}

function createFakeSession(user: typeof FAKE_USER_ADMIN) {
  return {
    access_token: 'fake-access-token',
    refresh_token: 'fake-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user,
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Mock the Supabase Auth token endpoint (sign-in) with specific user
 */
async function mockSignInWithUser(page: Page, user: typeof FAKE_USER_ADMIN) {
  await page.route('**/auth/v1/token**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(createFakeSession(user)),
    })
  })
}

/**
 * Mock the Supabase REST /profiles endpoint with specific role
 */
async function mockProfilesEndpoint(page: Page, userId: string, role: 'admin' | 'manager') {
  await page.route('**/rest/v1/profiles**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: userId, role }]),
    })
  })
}

/**
 * Mock the Supabase Auth /user endpoint
 */
async function mockAuthUser(page: Page, user: typeof FAKE_USER_ADMIN) {
  await page.route('**/auth/v1/user**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(user),
    })
  })
}

/**
 * Mock all Supabase REST data endpoints with empty arrays
 * EXCEPT profiles endpoint (which has its own specific mock)
 */
async function mockRestEndpoints(page: Page) {
  await page.route('**/rest/v1/**', (route: Route) => {
    // Don't intercept profiles endpoint - let the specific mock handle it
    if (route.request().url().includes('/profiles')) {
      return route.continue()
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

// ---------------------------------------------------------------------------
// Bug Condition Exploration Tests
// ---------------------------------------------------------------------------

test.describe('Bug Condition: Login Redirect After Successful Authentication', () => {
  
  test('Admin login should redirect from /login to / after successful authentication', async ({ page }) => {
    // Capture console logs
    page.on('console', msg => console.log('BROWSER:', msg.text()))
    
    // Capture network requests
    page.on('request', request => {
      if (request.url().includes('auth/v1') || request.url().includes('rest/v1/profiles')) {
        console.log('REQUEST:', request.method(), request.url())
      }
    })
    page.on('response', response => {
      if (response.url().includes('auth/v1') || response.url().includes('rest/v1/profiles')) {
        console.log('RESPONSE:', response.status(), response.url())
      }
    })
    
    // Setup: Mock successful admin login
    await mockSignInWithUser(page, FAKE_USER_ADMIN)
    await mockAuthUser(page, FAKE_USER_ADMIN)
    await mockProfilesEndpoint(page, FAKE_USER_ADMIN.id, 'admin')
    await mockRestEndpoints(page)

    // Navigate to login page
    await page.goto('/login')
    
    // Verify we're on the login page
    await expect(page).toHaveURL(/\/login/)
    
    // Fill in credentials and submit
    await page.locator('#email').fill('admin@example.com')
    await page.locator('#password').fill('validPassword123')
    await page.getByRole('button', { name: /sign in/i }).click()

    // Wait a bit and check localStorage
    await page.waitForTimeout(5000)
    const storageKeys = await page.evaluate(() => Object.keys(localStorage))
    console.log('LocalStorage keys after 5s:', storageKeys)
    const authKey = storageKeys.find(k => k.includes('auth-token'))
    if (authKey) {
      const authData = await page.evaluate((key) => localStorage.getItem(key), authKey)
      console.log('Auth data stored:', authData ? 'yes' : 'no')
    }

    // Expected behavior: Should navigate to / (dashboard)
    // Bug condition: User remains on /login despite successful authentication
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { 
      timeout: 10_000 
    })
    
    // Additional assertion: Verify dashboard content is visible (confirms we're on /)
    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 5_000 })
  })

  test('Manager login should redirect from /login to / after successful authentication', async ({ page }) => {
    // Setup: Mock successful manager login
    await mockSignInWithUser(page, FAKE_USER_MANAGER)
    await mockAuthUser(page, FAKE_USER_MANAGER)
    await mockProfilesEndpoint(page, FAKE_USER_MANAGER.id, 'manager')
    await mockRestEndpoints(page)

    // Navigate to login page
    await page.goto('/login')
    
    // Verify we're on the login page
    await expect(page).toHaveURL(/\/login/)
    
    // Fill in credentials and submit
    await page.locator('#email').fill('manager@example.com')
    await page.locator('#password').fill('validPassword123')
    await page.getByRole('button', { name: /sign in/i }).click()

    // Expected behavior: Should navigate to / (dashboard)
    // Bug condition: User remains on /login despite successful authentication
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { 
      timeout: 10_000 
    })
    
    // Additional assertion: Verify dashboard content is visible (confirms we're on /)
    await expect(page.getByText('Tips Manager').first()).toBeVisible({ timeout: 5_000 })
  })

  test('Login flow should set status to ready and navigate to / for valid role', async ({ page }) => {
    // Setup: Mock successful admin login
    await mockSignInWithUser(page, FAKE_USER_ADMIN)
    await mockAuthUser(page, FAKE_USER_ADMIN)
    await mockProfilesEndpoint(page, FAKE_USER_ADMIN.id, 'admin')
    await mockRestEndpoints(page)

    // Navigate to login page
    await page.goto('/login')
    
    // Fill in credentials and submit
    await page.locator('#email').fill('admin@example.com')
    await page.locator('#password').fill('validPassword123')
    await page.getByRole('button', { name: /sign in/i }).click()

    // Expected behavior per design document:
    // 1. result.navigatedTo = '/'
    // 2. result.statusUpdated = 'ready'
    
    // Verify navigation occurred
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/?$/, { 
      timeout: 10_000 
    })
    
    // Verify status is 'ready' by checking that:
    // - Loading screen is NOT visible
    // - Unauthorized screen is NOT visible
    // - Dashboard content IS visible
    await expect(page.getByText(/loading/i)).not.toBeVisible()
    await expect(page.getByText(/unauthorized/i)).not.toBeVisible()
    await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible({ timeout: 5_000 })
  })
})
