/**
 * E2E tests: CSV import with valid and invalid rows
 * Validates: Requirements 2.6, 2.7
 *
 * Tests cover the CSVImportDialog component triggered from EmployeeListPage:
 *  - Import CSV button is visible on the employee list page
 *  - Valid CSV: all required fields → 0 skipped rows → import succeeds
 *  - Invalid CSV: missing required fields → skipped rows listed with row number and field name
 *  - Mixed CSV: valid + invalid rows → summary shows both → only valid rows imported
 *  - Cancel: dialog closes without importing
 *
 * All Supabase REST calls are intercepted via page.route() so tests run
 * without a live backend.
 */

import { test, expect, type Page, type Route } from '@playwright/test'

// ---------------------------------------------------------------------------
// Shared fake data
// ---------------------------------------------------------------------------

const AREA_ID = 'area-test-00000000-0000-0000-0000-000000000001'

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

const FAKE_AREA = {
  id: AREA_ID,
  name: 'Front of House',
  percentage: 100,
  created_at: '2025-01-01T00:00:00.000Z',
}

/** A minimal employee record returned by the POST /employees endpoint */
function makeFakeEmployee(name: string, index: number) {
  return {
    id: `emp-test-${index.toString().padStart(8, '0')}`,
    full_name: name,
    email: null,
    phone: null,
    employment_type: 'full_time',
    area_id: AREA_ID,
    is_leader: false,
    is_active: true,
    created_at: '2025-01-01T00:00:00.000Z',
    updated_at: '2025-01-01T00:00:00.000Z',
  }
}

// ---------------------------------------------------------------------------
// CSV content helpers
// ---------------------------------------------------------------------------

/** All rows have the three required fields: full_name, employment_type, area_id */
const VALID_CSV = [
  'full_name,email,phone,employment_type,area_id,is_leader',
  `Alice Smith,,,full_time,${AREA_ID},false`,
  `Bob Jones,bob@example.com,,part_time,${AREA_ID},true`,
].join('\n')

/** Every row is missing a required field */
const INVALID_CSV = [
  'full_name,email,phone,employment_type,area_id,is_leader',
  // Row 2: missing full_name
  `,,,full_time,${AREA_ID},false`,
  // Row 3: missing employment_type
  `Carol White,,,,${AREA_ID},false`,
  // Row 4: missing area_id
  `Dave Brown,,,casual,,false`,
].join('\n')

/** Two valid rows followed by two invalid rows */
const MIXED_CSV = [
  'full_name,email,phone,employment_type,area_id,is_leader',
  // Row 2: valid
  `Eve Green,,,full_time,${AREA_ID},false`,
  // Row 3: valid
  `Frank Blue,,,part_time,${AREA_ID},false`,
  // Row 4: missing employment_type
  `Grace Red,,,,${AREA_ID},false`,
  // Row 5: missing area_id
  `Henry Black,,,casual,,false`,
].join('\n')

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
      body: JSON.stringify([{ id: FAKE_USER.id, role }]),
    })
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
 * Set up the standard mocks needed to render EmployeeListPage:
 *  - Auth session + user + profile
 *  - /areas → returns FAKE_AREA so the area filter is populated
 *  - /employees → returns empty list (no existing employees)
 *  - All other REST endpoints → empty arrays
 */
async function setupEmployeeListPage(page: Page) {
  await seedAuthSession(page)
  await mockAuthUser(page)
  await mockProfilesEndpoint(page, 'admin')
  await mockRestEndpoints(page)

  // Areas endpoint — needed by the filter dropdown and CSVImportDialog
  await page.route('**/rest/v1/areas**', (route: Route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([FAKE_AREA]),
    })
  })

  // Employees list — start empty so the page renders without a table
  await page.route('**/rest/v1/employees**', (route: Route) => {
    const method = route.request().method()
    if (method === 'POST') {
      // Return a fake created employee; the test can override this per-test
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(makeFakeEmployee('Imported Employee', 1)),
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
 * Open the CSV import dialog by clicking the "Import CSV" button.
 * Waits for the dialog to be visible before returning.
 */
async function openImportDialog(page: Page) {
  await page.getByRole('button', { name: /import csv/i }).click()
  await expect(page.getByRole('dialog', { name: /import employees from csv/i })).toBeVisible({
    timeout: 8_000,
  })
}

/**
 * Upload a CSV string via the hidden file input inside the dialog.
 * Uses page.setInputFiles() with an in-memory buffer.
 */
async function uploadCSV(page: Page, csvContent: string, filename = 'employees.csv') {
  await page.locator('#csv-file').setInputFiles({
    name: filename,
    mimeType: 'text/csv',
    buffer: Buffer.from(csvContent, 'utf-8'),
  })
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

test.describe('CSV import', () => {
  // -------------------------------------------------------------------------
  // 1. Import button visible
  // -------------------------------------------------------------------------

  test('Import CSV button is visible on the employee list page', async ({ page }) => {
    await setupEmployeeListPage(page)

    await page.goto('/employees')

    await expect(page.getByRole('button', { name: /import csv/i })).toBeVisible({ timeout: 8_000 })
  })

  // -------------------------------------------------------------------------
  // 2. Valid CSV import
  // Validates: Requirement 2.6
  // -------------------------------------------------------------------------

  test('valid CSV: validation summary shows 0 skipped rows and import succeeds', async ({ page }) => {
    let importCallCount = 0

    await setupEmployeeListPage(page)

    // Override the employees POST to count calls and return a fake employee
    await page.route('**/rest/v1/employees**', (route: Route) => {
      const method = route.request().method()
      if (method === 'POST') {
        importCallCount++
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(makeFakeEmployee('Imported Employee', importCallCount)),
        })
      } else {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        })
      }
    })

    await page.goto('/employees')
    await openImportDialog(page)
    await uploadCSV(page, VALID_CSV)

    // Validation summary should appear
    const summary = page.locator('.rounded-lg.border.bg-muted\\/40')
    await expect(summary).toBeVisible({ timeout: 8_000 })

    // Should show 2 valid rows and 0 skipped
    await expect(summary.getByText(/2 rows? valid/i)).toBeVisible()
    await expect(summary.getByText(/skipped/i)).not.toBeVisible()

    // The import button should be enabled and show the correct count
    const importBtn = page.getByRole('button', { name: /import 2 rows?/i })
    await expect(importBtn).toBeEnabled()

    // Click import
    await importBtn.click()

    // Success toast should appear
    await expect(page.getByText(/2 employees imported successfully/i)).toBeVisible({ timeout: 8_000 })

    // Dialog should close
    await expect(page.getByRole('dialog', { name: /import employees from csv/i })).not.toBeVisible()

    // Two POST requests should have been made
    expect(importCallCount).toBe(2)
  })

  // -------------------------------------------------------------------------
  // 3. Invalid CSV rows
  // Validates: Requirement 2.7
  // -------------------------------------------------------------------------

  test('invalid CSV: validation summary lists skipped rows with row number and missing field', async ({ page }) => {
    await setupEmployeeListPage(page)

    await page.goto('/employees')
    await openImportDialog(page)
    await uploadCSV(page, INVALID_CSV)

    // Validation summary should appear
    const summary = page.locator('.rounded-lg.border.bg-muted\\/40')
    await expect(summary).toBeVisible({ timeout: 8_000 })

    // All 3 data rows are invalid → 0 valid, 3 skipped
    await expect(summary.getByText(/0 rows? valid/i)).toBeVisible()
    await expect(summary.getByText(/3 rows? skipped/i)).toBeVisible()

    // Row 2: missing full_name
    await expect(summary.getByText(/row 2/i)).toBeVisible()
    await expect(summary.getByText(/full_name/i)).toBeVisible()

    // Row 3: missing employment_type
    await expect(summary.getByText(/row 3/i)).toBeVisible()
    await expect(summary.getByText(/employment_type/i)).toBeVisible()

    // Row 4: missing area_id
    await expect(summary.getByText(/row 4/i)).toBeVisible()
    await expect(summary.getByText(/area_id/i)).toBeVisible()

    // Import button should be disabled (no valid rows)
    const importBtn = page.getByRole('button', { name: /import 0 rows?/i })
    await expect(importBtn).toBeDisabled()
  })

  // -------------------------------------------------------------------------
  // 4. Mixed CSV
  // Validates: Requirements 2.6, 2.7
  // -------------------------------------------------------------------------

  test('mixed CSV: summary shows valid count and skipped rows; proceeding imports only valid rows', async ({ page }) => {
    let importCallCount = 0

    await setupEmployeeListPage(page)

    // Override the employees POST to count calls
    await page.route('**/rest/v1/employees**', (route: Route) => {
      const method = route.request().method()
      if (method === 'POST') {
        importCallCount++
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(makeFakeEmployee('Imported Employee', importCallCount)),
        })
      } else {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        })
      }
    })

    await page.goto('/employees')
    await openImportDialog(page)
    await uploadCSV(page, MIXED_CSV)

    // Validation summary should appear
    const summary = page.locator('.rounded-lg.border.bg-muted\\/40')
    await expect(summary).toBeVisible({ timeout: 8_000 })

    // 2 valid rows, 2 skipped rows
    await expect(summary.getByText(/2 rows? valid/i)).toBeVisible()
    await expect(summary.getByText(/2 rows? skipped/i)).toBeVisible()

    // Skipped row details
    // Row 4: missing employment_type
    await expect(summary.getByText(/row 4/i)).toBeVisible()
    await expect(summary.getByText(/employment_type/i)).toBeVisible()

    // Row 5: missing area_id
    await expect(summary.getByText(/row 5/i)).toBeVisible()
    await expect(summary.getByText(/area_id/i)).toBeVisible()

    // Import button should be enabled and show 2 rows
    const importBtn = page.getByRole('button', { name: /import 2 rows?/i })
    await expect(importBtn).toBeEnabled()

    // Proceed with import
    await importBtn.click()

    // Success toast for 2 employees
    await expect(page.getByText(/2 employees imported successfully/i)).toBeVisible({ timeout: 8_000 })

    // Only 2 POST requests (the 2 valid rows), not 4
    expect(importCallCount).toBe(2)
  })

  // -------------------------------------------------------------------------
  // 5. Cancel import
  // -------------------------------------------------------------------------

  test('cancel: clicking Cancel in the dialog closes it without importing', async ({ page }) => {
    let importCallCount = 0

    await setupEmployeeListPage(page)

    // Track any POST calls to employees
    await page.route('**/rest/v1/employees**', (route: Route) => {
      const method = route.request().method()
      if (method === 'POST') {
        importCallCount++
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify(makeFakeEmployee('Imported Employee', 1)),
        })
      } else {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        })
      }
    })

    await page.goto('/employees')
    await openImportDialog(page)
    await uploadCSV(page, VALID_CSV)

    // Wait for validation summary to confirm the file was parsed
    const summary = page.locator('.rounded-lg.border.bg-muted\\/40')
    await expect(summary).toBeVisible({ timeout: 8_000 })

    // Click Cancel
    await page.getByRole('button', { name: /^cancel$/i }).click()

    // Dialog should close
    await expect(page.getByRole('dialog', { name: /import employees from csv/i })).not.toBeVisible({
      timeout: 8_000,
    })

    // No import requests should have been made
    expect(importCallCount).toBe(0)
  })
})
