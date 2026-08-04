# Requirements Document

## Introduction

A full-stack web application for managing and distributing a hospitality tip pool among employees. The system allows admins and managers to configure areas, rates, log shifts, enter tip pool totals, run weighted distribution calculations, and export reports. Built with React + Vite + TypeScript on the frontend and Supabase (Postgres, Auth, Edge Functions, Realtime) on the backend.

## Glossary

- **System**: The Tips Management System web application
- **Admin**: A user with full read/write access to all features and configuration
- **Manager**: A user with read access to configuration and write access to shift logs and tip pools
- **Employee**: A staff member who participates in tip pool distributions
- **Area**: A named section of the venue (e.g. Floor, Bar) assigned a percentage share of the tip pool
- **Rate_Config**: Per-employment-type multiplier settings that affect an employee's final distribution share
- **Pay_Period**: A defined date range (with open/closed status) during which shifts are logged and a tip pool is distributed
- **Shift_Log**: A record of hours worked by an employee within a pay period
- **Tip_Pool**: A single total tip amount entered for a pay period
- **Distribution**: The calculated per-employee share of a tip pool, confirmed and made immutable after review
- **Distribution_Engine**: The calculation logic that computes weighted shares by area, hours, and rate multipliers
- **Audit_Log**: An immutable record of every data mutation, including actor, action, table, record, and payload
- **Profile**: A record in the `profiles` table linked to `auth.users`, storing the user's role
- **CSV**: Comma-separated values file format used for bulk import and export
- **PDF**: Portable Document Format used for distribution report export

---

## Requirements

### Requirement 1: Authentication and Role-Based Access

**User Story:** As a user, I want to log in with my email and password, so that I can access the system according to my assigned role.

#### Acceptance Criteria

1. THE System SHALL authenticate users via Supabase Auth using email and password credentials.
2. WHEN a user attempts to access any protected route without an active session, THE System SHALL redirect the user to the login page.
3. WHEN a user successfully authenticates, THE System SHALL load the user's role from the `profiles` table and apply role-based access controls for the session.
4. WHILE a user holds the `admin` role, THE System SHALL grant full read and write access to all features and configuration screens.
5. WHILE a user holds the `manager` role, THE System SHALL grant read access to configuration tables and write access to shift logs and tip pools only.
6. WHEN a user logs out, THE System SHALL invalidate the session and redirect the user to the login page.
7. IF a user's profile record does not contain a valid role (`admin` or `manager`), THEN THE System SHALL deny access and display an "Unauthorized" error message.

---

### Requirement 2: Employee Management

**User Story:** As an admin, I want to create, update, archive, and import employees, so that I can maintain an accurate roster for tip distribution.

#### Acceptance Criteria

1. THE System SHALL allow an admin to create an employee record with the fields: `full_name`, `email`, `phone` (optional), `employment_type` (full_time | part_time | casual), `area_id`, and `is_leader`.
2. THE System SHALL allow an admin to update any field on an existing employee record.
3. WHEN an admin sets `is_active` to false on an employee, THE System SHALL exclude that employee from future distribution calculations while preserving all historical distribution records.
4. THE System SHALL allow an admin to assign an employee to exactly one area via the `area_id` foreign key.
5. THE System SHALL allow an admin to toggle the `is_leader` flag on any employee record.
6. WHEN an admin uploads a CSV file for bulk import, THE System SHALL parse each row and create or update employee records according to the CSV column mapping.
7. IF a CSV row contains a missing required field (`full_name`, `employment_type`, `area_id`), THEN THE System SHALL skip that row and report the row number and missing field in a validation summary.
8. THE System SHALL display employees in a filterable, paginated list supporting filter by `area_id`, `employment_type`, and `is_active`.
9. WHEN a destructive action (archive or delete) is initiated on an employee, THE System SHALL display a confirmation dialog before executing the action.

---

### Requirement 3: Area Configuration

**User Story:** As an admin, I want to configure venue areas with percentage allocations, so that tip pool shares are distributed proportionally by area.

#### Acceptance Criteria

1. THE System SHALL allow an admin to create an area record with a `name` and a `percentage` value.
2. THE System SHALL allow an admin to update the `name` or `percentage` of an existing area.
3. THE System SHALL allow an admin to delete an area that has no employees assigned to it.
4. IF an admin attempts to delete an area that has one or more employees assigned to it, THEN THE System SHALL reject the deletion and display an error message identifying the conflict.
5. WHEN area percentage values are saved, THE System SHALL validate that the sum of all area `percentage` values equals 100%.
6. IF the sum of area `percentage` values does not equal 100%, THEN THE System SHALL reject the save operation and display an error message showing the current total.
7. THE System SHALL display a visual percentage bar showing each area's proportional share relative to the 100% total.

---

### Requirement 4: Rate Configuration

**User Story:** As an admin, I want to configure base and leader bonus multipliers per employment type, so that tip shares reflect seniority and employment status.

#### Acceptance Criteria

1. WHILE a user holds the `admin` role, THE System SHALL allow the user to update the `base_multiplier` and `leader_bonus_multiplier` for each `employment_type` in the `rate_config` table.
2. WHILE a user holds the `manager` role, THE System SHALL display rate configuration values in read-only mode.
3. WHEN an admin modifies a multiplier value, THE System SHALL display a live preview showing the effect of the new multiplier on a sample distribution before the change is saved.
4. WHEN rate configuration changes are saved, THE System SHALL record the update in the `audit_logs` table with the actor, previous values, and new values.

---

### Requirement 5: Pay Period Management

**User Story:** As an admin or manager, I want to create and manage pay periods, so that shift logs and tip pools are scoped to defined date ranges.

#### Acceptance Criteria

1. THE System SHALL allow an admin to create a pay period with a `label`, `start_date`, and `end_date`, with an initial status of `open`.
2. IF a user attempts to create a pay period whose date range overlaps with an existing pay period, THEN THE System SHALL reject the creation and display an error message identifying the conflicting period.
3. WHEN a distribution is confirmed for a pay period, THE System SHALL automatically set the pay period status to `closed`.
4. WHILE a pay period has `closed` status, THE System SHALL prevent any modifications to the shift logs or tip pool associated with that pay period.
5. THE System SHALL display pay periods in a list sorted by `start_date` descending, showing `label`, date range, and status.

---

### Requirement 6: Shift Log Management

**User Story:** As a manager or admin, I want to log hours worked per employee per pay period, so that the distribution engine can calculate hour-weighted shares.

#### Acceptance Criteria

1. THE System SHALL allow a manager or admin to create or update a shift log entry specifying `employee_id`, `pay_period_id`, and `hours_worked`.
2. WHILE a pay period has `open` status, THE System SHALL allow shift log entries to be created and updated for that period.
3. WHILE a pay period has `closed` status, THE System SHALL prevent creation or modification of shift log entries for that period.
4. IF `hours_worked` is submitted with a value less than or equal to zero, THEN THE System SHALL reject the entry and display a validation error.
5. THE System SHALL support Supabase Realtime subscriptions on the `shift_logs` table so that concurrent users see live updates to shift entries without a page refresh.

---

### Requirement 7: Tip Pool Entry

**User Story:** As a manager or admin, I want to enter the total tip amount for a pay period, so that the distribution engine has a confirmed total to allocate.

#### Acceptance Criteria

1. THE System SHALL allow a manager or admin to create one tip pool record per pay period, specifying `total_amount` and optional `notes`.
2. IF a tip pool record already exists for a pay period, THEN THE System SHALL allow the user to update `total_amount` and `notes` on that record while the pay period remains `open`.
3. IF `total_amount` is submitted with a value less than or equal to zero, THEN THE System SHALL reject the entry and display a validation error.
4. WHILE a pay period has `closed` status, THE System SHALL display the tip pool record in read-only mode.
5. THE System SHALL default the `currency` field to "AUD" on all new tip pool records.

---

### Requirement 8: Distribution Engine

**User Story:** As an admin or manager, I want to calculate and confirm a tip distribution for a pay period, so that each employee receives a fair, auditable share.

#### Acceptance Criteria

1. WHEN a distribution calculation is triggered for a pay period, THE Distribution_Engine SHALL compute each active employee's share using the formula: area percentage × hours worked × rate multiplier (base or base + leader bonus if `is_leader` is true).
2. WHEN a distribution calculation is triggered, THE Distribution_Engine SHALL store the intermediate values `area_share`, `hours_share`, and `rate_multiplier` alongside `gross_amount` and `final_amount` in the `distributions` table.
3. BEFORE a distribution is confirmed, THE System SHALL display a preview table showing each employee's calculated `final_amount` and the sum of all `final_amount` values.
4. IF the sum of all employee `final_amount` values does not equal the tip pool `total_amount` (within a tolerance of ±$0.01 for rounding), THEN THE System SHALL display a warning and prevent confirmation.
5. WHEN a distribution is confirmed, THE System SHALL write all distribution records atomically and set the pay period status to `closed`.
6. WHEN a distribution is confirmed, THE Distribution_Engine SHALL record the confirmation action in the `audit_logs` table.
7. WHILE a distribution has been confirmed, THE System SHALL treat all associated `distributions` records as immutable and prevent any updates or deletions.
8. IF a pay period has no active employees with shift log entries, THEN THE Distribution_Engine SHALL reject the calculation and display an error message.

---

### Requirement 9: Distribution History and Reporting

**User Story:** As an admin or manager, I want to view past distributions and export reports, so that I can review payouts and share records with employees.

#### Acceptance Criteria

1. THE System SHALL display a list of all confirmed distributions grouped by pay period, showing `label`, `total_amount`, and distribution date.
2. WHEN a user selects a pay period from the distribution history list, THE System SHALL display a drill-down view showing each employee's `final_amount`, `area_share`, `hours_share`, and `rate_multiplier` for that period.
3. THE System SHALL display an aggregate view showing total earnings per employee across all confirmed distributions, filterable by date range.
4. WHEN a user requests a CSV export for a distribution, THE System SHALL generate and download a CSV file containing one row per employee with columns: `full_name`, `area`, `hours_worked`, `rate_multiplier`, `gross_amount`, `final_amount`.
5. WHEN a user requests a PDF export for a distribution, THE System SHALL generate and download a PDF document containing the same data as the CSV export, formatted as a printable report.
6. THE System SHALL generate CSV and PDF exports entirely client-side without requiring a server-side call.

---

### Requirement 10: Dashboard

**User Story:** As an admin or manager, I want a dashboard overview, so that I can quickly assess the current state of tip pools and recent distributions.

#### Acceptance Criteria

1. THE System SHALL display summary cards on the dashboard showing: total employees (active), open pay periods count, and the most recent distribution total.
2. THE System SHALL display a bar chart on the dashboard showing the total distributed amount for each of the last 3 confirmed pay periods.
3. THE System SHALL display quick-action links on the dashboard for: creating a new pay period, logging shifts for the current open period, and entering a tip pool amount.
4. WHEN there is no data available for a dashboard component, THE System SHALL display an empty state with a call-to-action link relevant to that component.

---

### Requirement 11: Audit Trail

**User Story:** As an admin, I want to view a log of all data mutations, so that I can track who changed what and when.

#### Acceptance Criteria

1. THE System SHALL record an entry in the `audit_logs` table for every create, update, and delete operation on the tables: `employees`, `areas`, `rate_config`, `pay_periods`, `shift_logs`, `tip_pools`, and `distributions`.
2. EACH audit log entry SHALL contain: `actor_id` (FK to profiles), `action` (create | update | delete), `table_name`, `record_id`, `payload` (jsonb with before/after values), and `created_at`.
3. WHILE a user holds the `admin` role, THE System SHALL display the audit log as a paginated, filterable table supporting filter by `table_name`, `actor_id`, and date range.
4. WHILE a user holds the `manager` role, THE System SHALL not expose the audit log UI.
5. THE System SHALL enforce audit log immutability via Supabase Row Level Security by granting INSERT-only access to the `audit_logs` table for all authenticated roles.

---

### Requirement 12: UX and Accessibility Standards

**User Story:** As any user, I want a responsive, accessible interface with clear feedback, so that I can use the system efficiently on desktop and mobile.

#### Acceptance Criteria

1. THE System SHALL render all pages with a responsive layout that is functional on viewport widths from 375px to 1920px.
2. WHEN an asynchronous operation (create, update, delete, calculate, export) is in progress, THE System SHALL display a loading indicator or skeleton screen.
3. WHEN an asynchronous operation completes successfully, THE System SHALL display a toast notification confirming the outcome.
4. WHEN an asynchronous operation fails, THE System SHALL display a toast notification with a human-readable error message.
5. WHEN a form field fails inline validation, THE System SHALL display an error message adjacent to the field without requiring form submission.
6. WHEN a list view contains no records, THE System SHALL display an empty state message and a call-to-action to create the first record.
7. THE System SHALL display a confirmation dialog before executing any destructive action (delete, archive, close pay period, confirm distribution).

---

### Requirement 13: Data Integrity and Security

**User Story:** As a system operator, I want all data access enforced at the database level, so that no client-side bypass can expose or corrupt data.

#### Acceptance Criteria

1. THE System SHALL enable Supabase Row Level Security on all tables: `employees`, `areas`, `rate_config`, `pay_periods`, `shift_logs`, `tip_pools`, `distributions`, `audit_logs`, and `profiles`.
2. WHILE a user holds the `admin` role, THE System SHALL enforce RLS policies granting full read and write access on all tables.
3. WHILE a user holds the `manager` role, THE System SHALL enforce RLS policies granting read-only access on `areas`, `rate_config`, and `profiles`, and read/write access on `shift_logs` and `tip_pools`.
4. THE System SHALL provide a `seed.sql` file containing sample data for all tables to support development and demonstration environments.
5. WHEN the application is built for production, THE System SHALL not expose Supabase service-role keys in any client-side bundle.
