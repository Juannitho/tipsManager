# Bugfix Requirements Document

## Introduction

This document addresses a critical authentication flow bug where users successfully authenticate but are not redirected to the dashboard. The authentication token is created correctly (visible in Application tab), but the navigation logic fails to trigger, leaving users stuck on the login page despite being authenticated.

The bug affects the core user experience by preventing authenticated users from accessing the application, requiring manual URL navigation as a workaround.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN user submits valid credentials via the login form THEN the system creates an authentication token but does not navigate away from the login page

1.2 WHEN authentication succeeds and the auth token is stored THEN the system leaves the user on `/login` instead of redirecting to the dashboard

1.3 WHEN `onAuthStateChange` listener receives a `SIGNED_IN` event after login THEN the system fails to trigger the navigation to `/`

### Expected Behavior (Correct)

2.1 WHEN user submits valid credentials via the login form THEN the system SHALL authenticate the user AND navigate to the dashboard (`/`) page

2.2 WHEN authentication succeeds and a valid role is fetched from the profiles table THEN the system SHALL automatically redirect the user to `/`

2.3 WHEN `onAuthStateChange` listener receives a `SIGNED_IN` event with a valid role THEN the system SHALL trigger `navigate('/')` to redirect the user

### Unchanged Behavior (Regression Prevention)

3.1 WHEN user is already authenticated and refreshes the page THEN the system SHALL CONTINUE TO maintain the session and display the appropriate page

3.2 WHEN user logs out THEN the system SHALL CONTINUE TO navigate to `/login` as expected

3.3 WHEN user has an invalid or missing role THEN the system SHALL CONTINUE TO display the "Unauthorized" screen without navigating

3.4 WHEN authentication fails with invalid credentials THEN the system SHALL CONTINUE TO display the error message on the login page without navigation

3.5 WHEN `onAuthStateChange` receives an `INITIAL_SESSION` event THEN the system SHALL CONTINUE TO skip navigation (handled by init function)

---

## Bug Condition Analysis

### Bug Condition Function

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type AuthEvent
  OUTPUT: boolean

  // Returns true when the bug condition is met
  // X represents an authentication event with properties:
  //   - event: AuthChangeEvent type (SIGNED_IN, SIGNED_OUT, etc.)
  //   - session: Session object or null
  //   - role: UserRole or null (fetched from profiles)
  //   - currentPath: string (current route path)

  RETURN (
    X.event = 'SIGNED_IN' AND
    X.session IS NOT NULL AND
    X.role IS NOT NULL AND
    X.role IN ['admin', 'manager'] AND
    X.currentPath = '/login'
  )
END FUNCTION
```

### Property Specification

```pascal
// Property: Fix Checking - Login Redirect
FOR ALL X WHERE isBugCondition(X) DO
  result ← handleAuthStateChange'(X)
  ASSERT (
    result.navigatedTo = '/' AND
    result.statusUpdated = 'ready'
  )
END FOR
```

**Key Definitions:**

- **F**: The original (unfixed) `onAuthStateChange` handler in AuthProvider.tsx
- **F'**: The fixed `onAuthStateChange` handler that correctly triggers navigation

### Preservation Goal

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

This ensures that for all non-buggy authentication events (logout, initial session, unauthorized users, already-authenticated page refreshes), the fixed code behaves identically to the original.

---

## Concrete Counterexample

**Scenario**: User logs in with valid admin credentials

**Input**:

- Email: `admin@example.com`
- Password: `validPassword123`
- Current path: `/login`

**Current Behavior (Defect)**:

1. User submits login form
2. `supabase.auth.signInWithPassword()` succeeds
3. Auth token created in browser storage
4. `onAuthStateChange` fires with event `SIGNED_IN`
5. Role fetched successfully: `admin`
6. Status set to `ready`
7. **Navigation to `/` does NOT occur**
8. User remains on `/login` page

**Expected Behavior (Correct)**:

1. User submits login form
2. `supabase.auth.signInWithPassword()` succeeds
3. Auth token created in browser storage
4. `onAuthStateChange` fires with event `SIGNED_IN`
5. Role fetched successfully: `admin`
6. Status set to `ready`
7. **`navigate('/')` is called**
8. User is redirected to dashboard page
