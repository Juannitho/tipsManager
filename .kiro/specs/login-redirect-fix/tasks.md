# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Login Redirect After Successful Authentication
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: For deterministic bugs, scope the property to the concrete failing case(s) to ensure reproducibility
  - Test that when a SIGNED_IN event occurs with valid session, valid role (admin or manager), and current path is `/login`, the system navigates to `/`
  - Write end-to-end test simulating: navigate to `/login` → submit valid credentials → verify navigation to `/` occurs
  - Test cases: Admin login (admin@example.com), Manager login (manager@example.com)
  - The test assertions should match the Expected Behavior Properties from design: `result.navigatedTo = '/'` AND `result.statusUpdated = 'ready'`
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct - it proves the bug exists)
  - Document counterexamples found: "User remains on `/login` after successful authentication instead of being redirected to `/`"
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Non-Login Authentication Behaviors
  - **IMPORTANT**: Follow observation-first methodology
  - Observe behavior on UNFIXED code for non-buggy inputs (cases where isBugCondition returns false)
  - Write property-based tests capturing observed behavior patterns from Preservation Requirements:
    - **Logout Navigation**: Observe that logout navigates to `/login` on unfixed code, write test to verify this continues
    - **Unauthorized Screen**: Observe that users with invalid/missing roles see unauthorized screen without navigation, write test to verify this continues
    - **Invalid Credentials**: Observe that invalid credentials display error on login page without navigation, write test to verify this continues
    - **Page Refresh**: Observe that page refreshes maintain session and display current page without navigation, write test to verify this continues
    - **Initial Session Skip**: Observe that INITIAL_SESSION events are skipped by listener, write test to verify this continues
  - Property-based testing generates many test cases for stronger guarantees
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 3. Fix for missing navigate dependency causing stale closure
  - [x] 3.1 Implement the fix
    - Add `navigate` to the useEffect dependency array in `src/components/AuthProvider.tsx` (line 95)
    - Change from `[setSession, setRole]` to `[setSession, setRole, navigate]`
    - This ensures the effect captures the correct reference to the navigate function and prevents stale closures
    - Verify the existing navigation logic on line 87 (`navigate('/')`) is correctly placed within the `if (role)` block
    - Optionally add explicit path check before navigation for additional safety:
      ```typescript
      if (role) {
        setStatus("ready");
        if (window.location.pathname === "/login") {
          navigate("/");
        }
      }
      ```
    - Consider using `navigate("/", { replace: true })` to prevent back-button issues
    - _Bug_Condition: isBugCondition(input) where input.event = 'SIGNED_IN' AND input.session IS NOT NULL AND input.role IN ['admin', 'manager'] AND input.currentPath = '/login'_
    - _Expected_Behavior: FOR ALL X WHERE isBugCondition(X) DO result.navigatedTo = '/' AND result.statusUpdated = 'ready'_
    - _Preservation: FOR ALL X WHERE NOT isBugCondition(X) DO F(X) = F'(X) - all non-buggy authentication events produce identical behavior_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Login Redirect After Successful Authentication
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - Verify that admin and manager users are successfully redirected to `/` after login
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Non-Login Authentication Behaviors
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all preservation behaviors still work correctly:
      - Logout still navigates to `/login`
      - Unauthorized users still see unauthorized screen
      - Invalid credentials still show error on login page
      - Page refreshes still maintain session
      - INITIAL_SESSION events still skipped
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 4. Checkpoint - Ensure all tests pass
  - Run all tests (bug condition + preservation) to verify complete fix
  - Verify no regressions in authentication flow
  - Test both admin and manager login flows end-to-end
  - Test logout, unauthorized, and page refresh scenarios
  - If any issues arise, ask the user for guidance before proceeding
