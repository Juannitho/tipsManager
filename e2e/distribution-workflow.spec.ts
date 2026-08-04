/**
 * E2E tests: Full distribution workflow
 * Validates: Requirements 5.1, 6.1, 7.1, 8.3, 8.5, 9.4, 9.5
 *
 * Covers the complete lifecycle:
 *   1. Create pay period  → success toast + redirect
 *   2. Log shifts         → hours saved for an employee
 *   3. Enter tip pool     → total_amount saved
 *   4. Preview            → distribution preview table appears
 *   5. Confirm            → pay period becomes closed
 *   6. Export CSV         → download triggered
 *   7. Export PDF         → download triggered
 *
 * All Supabase REST and Edge Function calls are intercepted via page.route()
 * so the tests run without a live backend.
 */

import { test, expect, type Page, type Route } from '@playwright/test'

// ---------------------------------------------------------------------------
// Shared fake data
// ---------------------------------------------------------------------------

const PAY_PERIOD_ID = 'pp-test-00000000-0000-0000-0000-000000000001'
const EMPLOYEE_ID = 'emp-test-00000000-0000-0000-0000-000000000001'
const AREA_ID = 'area-test-00000000-0000-0000-0000-000000000001'
const SHIFT_LOG_ID = 'sl-test-00000000-0000-0000-0000-000000000001'
const TIP_POOL_ID = 'tp-test-00000000-0000-0000-0000-000000000001'
const DIST_ROW_ID = 'dr-test-00000000-0000-0000-0000-000000000001'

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

const FAKE_SESSION_JSON = JSON.stringify(FAKE_SESSION)

/** Open pay period returned by the REST mock */
const OPEN_PAY_PERIOD = {
  id: PAY_PERIOD_ID,
  label: 'Week 1 – July 2025',
  start_date: '2025-07-01',
  end_date: '2025-07-07',
  status: 'open',
  created_at: '2025-07-01T00:00:00.000Z',
}

/** Closed pay period (after confirm) */
const CLOSED_PAY_PERIOD = { ...OPEN_PAY_PERIOD, status: 'closed' }

const FAKE_AREA = {
  id: AREA_ID,
  name: 'Front of House',
  percentage: 100,
  created_at: '2025-01-01T00:00:00.000Z',
}

const FAKE_EMPLOYEE = {
  id: EMPLOYEE_ID,
  full_name: 'Alice Smith',
  area_id: AREA_ID,
  is_active: true,
  employment_type: 'full_time',
  created_at: '2025-01-01T00:00:00.000Z',
}

const FAKE_SHIFT_LOG = {
  id: SHIFT_LOG_ID,
  employee_id: EMPLOYEE_ID,
  pay_period_id: PAY_PERIOD_ID,
  hours_worked: 8,
  created_at: '2025-07-01T00:00:00.000Z',
  employees: {
    id: EMPLOYEE_ID,
    full_name: 'Alice Smith',
    area_id: AREA_ID,
  },
}

const FAKE_TIP_POOL = {
  id: TIP_POOL_ID,
  pay_period_id: PAY_PERIOD_ID,
  total_amount: 500,
  notes: null,
  currency: 'AUD',
  created_at: '2025-07-01T00:00:00.000Z',
}

/** Distribution row returned by the Edge Function (preview / confirm) */
const PREVIEW_ROW = {
  pay_period_id: PAY_PERIOD_ID,
  employee_id: EMPLOYEE_ID,
  employee_name: 'Alice Smith',
  area_share: 1.0,
  hours_share: 8,
  rate_multiplier: 1.0,
  gross_amount: 500,
  final_amount: 500,
}

/** Distribution row stored in the DB after confirmation */
const CONFIRMED_DIST_ROW = {
  id: DIST_ROW_ID,
  pay_period_id: PAY_PERIOD_ID,
  employee_id: EMPLOYEE_ID,
  area_share: 1.0,
  hours_share: 8,
  rate_multiplier: 1.0,
  gross_amount: 500,
  final_amount: 500,
  confirmed_at: '2025-07-07T12:00:00.000Z',
  created_at: '2025-07-07T12:00:00.000Z',
  employees: {
    id: EMPLOYEE_ID,
    full_name: 'Alice Smith',
    area_id: AREA_ID,
    areas: { id: AREA_ID, name: 'Front of House', percentage: 100 },
  },
}

// ---------------------------------------------------------------------------
// Helpers (mirrors the pattern from login-dashboard.spec.ts)
// ---------------------------------------------------------------------------

/**
 * Seed localStorage with a valid fake session so AuthProvider initialises
 * as authenticated without any network call.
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
async function mockProfilesEndpoint(page: Page, role: 'admin' | 'manager' = 'admin') {
  await page.route('**/rest/v1/profiles**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      // maybeSingle() expects a single object, not an array
      body: JSON.stringify({ id: FAKE_USER.id, role }),
    })
  })
}

/**
 * Mock all Supabase REST data endpoints with sensible empty defaults.
 * Individual tests override specific endpoints as needed.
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
        headers: { 'Content-Range': '0-0/0', 'Content-Type': 'application/json' },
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
 * Mock the Supabase Auth /user endpoint.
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
 * Set up all mocks needed for the pay period detail page (shifts tab).
 * Registers routes for pay_periods, areas, employees, shift_logs, tip_pools,
 * distributions, and the realtime channel endpoint.
 */
async function mockPayPeriodDetailEndpoints(
  page: Page,
  opts: { payPeriodStatus?: 'open' | 'closed' } = {},
) {
  const status = opts.payPeriodStatus ?? 'open'
  const payPeriod = status === 'closed' ? CLOSED_PAY_PERIOD : OPEN_PAY_PERIOD

  // Single pay period fetch (used by PayPeriodDetailPage and DistributionDetailPage)
  await page.route(`**/rest/v1/pay_periods**`, (route: Route) => {
    const url = route.request().url()
    if (url.includes(`eq.id=${PAY_PERIOD_ID}`) || url.includes(`eq.id=eq.${PAY_PERIOD_ID}`)) {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payPeriod),
      })
    } else {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([payPeriod]),
      })
    }
  })

  // Areas
  await page.route('**/rest/v1/areas**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([FAKE_AREA]),
    })
  })

  // Employees
  await page.route('**/rest/v1/employees**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([FAKE_EMPLOYEE]),
    })
  })

  // Shift logs
  await page.route('**/rest/v1/shift_logs**', (route: Route) => {
    const method = route.request().method()
    if (method === 'POST' || method === 'PATCH') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(FAKE_SHIFT_LOG),
      })
    } else {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([FAKE_SHIFT_LOG]),
      })
    }
  })

  // Tip pools
  await page.route('**/rest/v1/tip_pools**', (route: Route) => {
    const method = route.request().method()
    if (method === 'POST' || method === 'PATCH') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(FAKE_TIP_POOL),
      })
    } else {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(FAKE_TIP_POOL),
      })
    }
  })

  // Distributions (confirmed rows, used by DistributionPreview when closed)
  await page.route('**/rest/v1/distributions**', (route: Route) => {
    if (status === 'closed') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([CONFIRMED_DIST_ROW]),
      })
    } else {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      })
    }
  })

  // Supabase Realtime channel (WebSocket upgrade — just abort gracefully)
  await page.route('**/realtime/v1/**', (route: Route) => {
    route.abort()
  })
}

/**
 * Mock the confirm-distribution Edge Function.
 * In preview mode it returns rows without writing to the DB.
 * In confirm mode it returns 200 with no body.
 */
async function mockEdgeFunction(page: Page) {
  await page.route('**/functions/v1/confirm-distribution**', (route: Route) => {
    const body = route.request().postDataJSON() as { preview?: boolean } | null
    if (body?.preview === true) {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          rows: [PREVIEW_ROW],
          totalAmount: 500,
          warnings: [],
        }),
      })
    } else {
      // Confirm — no body needed
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true }),
      })
    }
  })
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

test.describe('Full distribution workflow', () => {
  // -------------------------------------------------------------------------
  // 1. Create pay period
  // Validates: Requirement 5.1
  // -------------------------------------------------------------------------

  test('create pay period: fill form and submit → success toast and redirect', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockRestEndpoints(page)
    await mockProfilesEndpoint(page, 'admin')

    // Mock the pay_periods POST to return the new pay period
    await page.route('**/rest/v1/pay_periods**', (route: Route) => {
      const method = route.request().method()
      if (method === 'POST') {
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(OPEN_PAY_PERIOD),
        })
      } else {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([OPEN_PAY_PERIOD]),
        })
      }
    })

    await page.goto('/pay-periods/new')

    // Fill in the form fields
    await page.locator('#label').fill('Week 1 – July 2025')
    await page.locator('#start_date').fill('2025-07-01')
    await page.locator('#end_date').fill('2025-07-07')

    await page.getByRole('button', { name: /create pay period/i }).click()

    // Should show a success toast
    await expect(page.getByText(/pay period created successfully/i)).toBeVisible({ timeout: 8_000 })

    // Should redirect away from /pay-periods/new
    await expect(page).toHaveURL(/\/pay-periods/, { timeout: 8_000 })
    await expect(page).not.toHaveURL(/\/pay-periods\/new/)
  })

  // -------------------------------------------------------------------------
  // 2. Log shifts
  // Validates: Requirement 6.1
  // -------------------------------------------------------------------------

  test('log shifts: enter hours for an employee → value is saved', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockProfilesEndpoint(page, 'admin')
    await mockPayPeriodDetailEndpoints(page)

    // Start with no shift logs so the employee shows "Not logged"
    await page.route('**/rest/v1/shift_logs**', (route: Route) => {
      const method = route.request().method()
      if (method === 'POST') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(FAKE_SHIFT_LOG),
        })
      } else {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        })
      }
    })

    await page.goto(`/pay-periods/${PAY_PERIOD_ID}`)

    // The Shifts tab is active by default — wait for the table to render
    await expect(page.getByRole('table', { name: /shift log table/i })).toBeVisible({ timeout: 8_000 })

    // Click the edit button for Alice Smith
    await page.getByRole('button', { name: /edit hours for alice smith/i }).click()

    // The inline input should appear
    const hoursInput = page.getByRole('spinbutton', { name: /hours worked for alice smith/i })
    await expect(hoursInput).toBeVisible()

    await hoursInput.fill('8')

    // Save
    await page.getByRole('button', { name: /save hours for alice smith/i }).click()

    // Success toast
    await expect(page.getByText(/saved 8h for alice smith/i)).toBeVisible({ timeout: 8_000 })
  })

  // -------------------------------------------------------------------------
  // 3. Enter tip pool
  // Validates: Requirement 7.1
  // -------------------------------------------------------------------------

  test('enter tip pool: fill total_amount and submit → value is saved', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockProfilesEndpoint(page, 'admin')
    await mockPayPeriodDetailEndpoints(page)

    // Return null for the initial tip pool fetch so the form shows empty
    await page.route('**/rest/v1/tip_pools**', (route: Route) => {
      const method = route.request().method()
      if (method === 'POST') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(FAKE_TIP_POOL),
        })
      } else {
        // maybeSingle returns null (empty body) when no row exists
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(null),
        })
      }
    })

    await page.goto(`/pay-periods/${PAY_PERIOD_ID}`)

    // Switch to the Tip Pool tab
    await page.getByRole('button', { name: /tip pool/i }).click()

    // Fill in the total amount
    await page.locator('#total_amount').fill('500')

    // Submit
    await page.getByRole('button', { name: /save tip pool/i }).click()

    // Success toast
    await expect(page.getByText(/tip pool saved successfully/i)).toBeVisible({ timeout: 8_000 })
  })

  // -------------------------------------------------------------------------
  // 4. Preview distribution
  // Validates: Requirements 8.3, 8.5
  // -------------------------------------------------------------------------

  test('preview distribution: click preview → distribution preview table appears', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockProfilesEndpoint(page, 'admin')
    await mockPayPeriodDetailEndpoints(page)
    await mockEdgeFunction(page)

    await page.goto(`/pay-periods/${PAY_PERIOD_ID}`)

    // Switch to the Distribution tab
    await page.getByRole('button', { name: /distribution/i }).click()

    // Click "Preview Distribution"
    await page.getByRole('button', { name: /preview distribution/i }).click()

    // The preview table should appear
    await expect(
      page.getByRole('table', { name: /distribution preview table/i }),
    ).toBeVisible({ timeout: 8_000 })

    // Alice Smith's row should be visible with the correct final amount
    await expect(page.getByText('Alice Smith')).toBeVisible()
    await expect(page.getByText(/\$500\.00/)).toBeVisible()
  })

  // -------------------------------------------------------------------------
  // 5. Confirm distribution
  // Validates: Requirements 8.3, 8.5
  // -------------------------------------------------------------------------

  test('confirm distribution: click confirm and accept dialog → pay period becomes closed', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockProfilesEndpoint(page, 'admin')
    await mockPayPeriodDetailEndpoints(page)
    await mockEdgeFunction(page)

    // After confirmation the pay period query should return the closed version.
    // We track whether confirm has been called so we can switch the mock response.
    let confirmed = false

    await page.route('**/rest/v1/pay_periods**', (route: Route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(confirmed ? CLOSED_PAY_PERIOD : OPEN_PAY_PERIOD),
      })
    })

    await page.route('**/functions/v1/confirm-distribution**', (route: Route) => {
      const body = route.request().postDataJSON() as { preview?: boolean } | null
      if (body?.preview === true) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ rows: [PREVIEW_ROW], totalAmount: 500, warnings: [] }),
        })
      } else {
        confirmed = true
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true }),
        })
      }
    })

    await page.goto(`/pay-periods/${PAY_PERIOD_ID}`)

    // Switch to Distribution tab and preview first
    await page.getByRole('button', { name: /distribution/i }).click()
    await page.getByRole('button', { name: /preview distribution/i }).click()
    await expect(
      page.getByRole('table', { name: /distribution preview table/i }),
    ).toBeVisible({ timeout: 8_000 })

    // Click "Confirm Distribution"
    await page.getByRole('button', { name: /confirm distribution/i }).click()

    // The confirm dialog should appear
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByText(/this will finalise the distribution/i)).toBeVisible()

    // Accept the dialog
    await page.getByRole('button', { name: /^confirm$/i }).click()

    // Success toast
    await expect(
      page.getByText(/distribution confirmed and pay period closed/i),
    ).toBeVisible({ timeout: 8_000 })
  })

  // -------------------------------------------------------------------------
  // 6. Export CSV
  // Validates: Requirement 9.4
  // -------------------------------------------------------------------------

  test('export CSV: click Export CSV on distribution detail → download is triggered', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockProfilesEndpoint(page, 'admin')
    await mockRestEndpoints(page)

    // Mock the distributions detail endpoint with confirmed rows
    await page.route('**/rest/v1/distributions**', (route: Route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([CONFIRMED_DIST_ROW]),
      })
    })

    // Mock the pay period fetch for the detail page header
    await page.route('**/rest/v1/pay_periods**', (route: Route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(CLOSED_PAY_PERIOD),
      })
    })

    await page.goto(`/history/${PAY_PERIOD_ID}`)

    // Wait for the distribution table to render
    await expect(page.getByText('Alice Smith')).toBeVisible({ timeout: 8_000 })

    // Listen for the download event triggered by the CSV export
    const downloadPromise = page.waitForEvent('download', { timeout: 8_000 })

    await page.getByRole('button', { name: /export csv/i }).click()

    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.csv$/)
  })

  // -------------------------------------------------------------------------
  // 7. Export PDF
  // Validates: Requirement 9.5
  // -------------------------------------------------------------------------

  test('export PDF: click Export PDF on distribution detail → download is triggered', async ({ page }) => {
    await seedAuthSession(page)
    await mockAuthUser(page)
    await mockProfilesEndpoint(page, 'admin')
    await mockRestEndpoints(page)

    // Mock the distributions detail endpoint with confirmed rows
    await page.route('**/rest/v1/distributions**', (route: Route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([CONFIRMED_DIST_ROW]),
      })
    })

    // Mock the pay period fetch for the detail page header
    await page.route('**/rest/v1/pay_periods**', (route: Route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(CLOSED_PAY_PERIOD),
      })
    })

    await page.goto(`/history/${PAY_PERIOD_ID}`)

    // Wait for the distribution table to render
    await expect(page.getByText('Alice Smith')).toBeVisible({ timeout: 8_000 })

    // Listen for the download event triggered by the PDF export
    const downloadPromise = page.waitForEvent('download', { timeout: 8_000 })

    await page.getByRole('button', { name: /export pdf/i }).click()

    const download = await downloadPromise
    expect(download.suggestedFilename()).toMatch(/\.pdf$/)
  })
})
