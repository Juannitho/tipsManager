# Design Document: Tips Management System

## Overview

The Tips Management System is a full-stack web application that enables hospitality venues to manage and distribute tip pools among employees. Admins configure areas, rates, and employees; managers log shifts and enter tip totals; the distribution engine computes weighted per-employee payouts; and both roles can export reports.

**Tech Stack:**

- Frontend: React 18 + Vite + TypeScript
- UI: Tailwind CSS + shadcn/ui component library
- State: TanStack Query (server state) + Zustand (auth/session state)
- Backend: Supabase (Postgres + Auth + Edge Functions + Realtime)
- Export: `papaparse` (CSV) + `jspdf` + `jspdf-autotable` (PDF), both client-side

---

## Architecture

```mermaid
graph TD
    Browser["Browser (React + Vite)"]
    SupabaseAuth["Supabase Auth"]
    SupabaseDB["Supabase Postgres (RLS)"]
    SupabaseRealtime["Supabase Realtime"]
    SupabaseEdge["Supabase Edge Functions"]

    Browser -->|"email/password"| SupabaseAuth
    Browser -->|"REST / PostgREST"| SupabaseDB
    Browser -->|"WebSocket subscription"| SupabaseRealtime
    Browser -->|"invoke (distribution calc)"| SupabaseEdge
    SupabaseEdge -->|"atomic write"| SupabaseDB
    SupabaseRealtime -->|"shift_logs changes"| Browser
```

### Key Architectural Decisions

1. **RLS as the security boundary** — All access control is enforced at the Postgres layer via Row Level Security policies. The frontend never trusts its own role checks for data access.
2. **Distribution Engine as Edge Function** — The weighted calculation and atomic commit (distributions + pay period close) runs in a Supabase Edge Function to avoid race conditions and ensure the operation is transactional.
3. **Client-side exports** — CSV and PDF generation happen entirely in the browser using `papaparse` and `jspdf`, avoiding any server-side file generation.
4. **Realtime on shift_logs only** — Supabase Realtime subscriptions are scoped to the `shift_logs` table to support concurrent shift entry without page refreshes.
5. **Audit logging via Postgres triggers** — `audit_logs` entries are written by database triggers on each mutated table, ensuring no client-side code can bypass the audit trail.

---

## Components and Interfaces

### Frontend Route Structure

```
/login                          → LoginPage
/                               → DashboardPage (protected)
/employees                      → EmployeeListPage (admin only)
/employees/new                  → EmployeeFormPage (admin only)
/employees/:id/edit             → EmployeeFormPage (admin only)
/areas                          → AreaConfigPage (admin only)
/rates                          → RateConfigPage (admin only)
/pay-periods                    → PayPeriodListPage
/pay-periods/new                → PayPeriodFormPage (admin only)
/pay-periods/:id                → PayPeriodDetailPage
/pay-periods/:id/shifts         → ShiftLogPage
/pay-periods/:id/tip-pool       → TipPoolPage
/pay-periods/:id/distribution   → DistributionPage
/history                        → DistributionHistoryPage
/history/:payPeriodId           → DistributionDetailPage
/audit                          → AuditLogPage (admin only)
```

### Component Tree (key pages)

```
App
├── AuthProvider (Zustand + Supabase session listener)
├── ProtectedRoute (redirects to /login if no session)
│   ├── AppShell (sidebar nav + topbar)
│   │   ├── DashboardPage
│   │   │   ├── SummaryCards
│   │   │   ├── RecentDistributionsChart (recharts)
│   │   │   └── QuickActions
│   │   ├── EmployeeListPage
│   │   │   ├── EmployeeFilters
│   │   │   ├── EmployeeTable (paginated)
│   │   │   └── CSVImportDialog
│   │   ├── AreaConfigPage
│   │   │   ├── AreaList
│   │   │   ├── AreaForm
│   │   │   └── PercentageBar
│   │   ├── RateConfigPage
│   │   │   ├── RateTable (editable for admin, read-only for manager)
│   │   │   └── RatePreview
│   │   ├── PayPeriodDetailPage
│   │   │   ├── ShiftLogTable (Realtime-subscribed)
│   │   │   ├── TipPoolForm
│   │   │   └── DistributionPreview
│   │   ├── DistributionHistoryPage
│   │   │   └── DistributionDetailPage
│   │   │       ├── DistributionTable
│   │   │       ├── ExportCSVButton
│   │   │       └── ExportPDFButton
│   │   └── AuditLogPage (admin only)
└── LoginPage
```

### Key Service Interfaces

```typescript
// src/lib/supabase.ts — typed Supabase client
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);

// src/services/distribution.ts
interface DistributionInput {
  payPeriodId: string;
}
interface DistributionResult {
  rows: DistributionRow[];
  totalAmount: number;
  warnings: string[];
}
async function previewDistribution(
  input: DistributionInput,
): Promise<DistributionResult>;
async function confirmDistribution(input: DistributionInput): Promise<void>;

// src/services/export.ts
function exportDistributionCSV(rows: DistributionRow[], filename: string): void;
function exportDistributionPDF(
  rows: DistributionRow[],
  meta: ReportMeta,
  filename: string,
): void;

// src/hooks/useShiftLogRealtime.ts
function useShiftLogRealtime(payPeriodId: string): ShiftLog[];
// Subscribes to INSERT/UPDATE/DELETE on shift_logs filtered by pay_period_id
```

---

## Data Models

### Database Schema

```sql
-- profiles (extends auth.users)
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('admin', 'manager')),
  full_name   text,
  created_at  timestamptz not null default now()
);

-- areas
create table areas (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  percentage  numeric(5,2) not null check (percentage > 0 and percentage <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- rate_config
create table rate_config (
  id                      uuid primary key default gen_random_uuid(),
  employment_type         text not null unique check (employment_type in ('full_time','part_time','casual')),
  base_multiplier         numeric(4,2) not null check (base_multiplier > 0),
  leader_bonus_multiplier numeric(4,2) not null check (leader_bonus_multiplier >= 0),
  updated_at              timestamptz not null default now()
);

-- employees
create table employees (
  id               uuid primary key default gen_random_uuid(),
  full_name        text not null,
  email            text,
  phone            text,
  employment_type  text not null check (employment_type in ('full_time','part_time','casual')),
  area_id          uuid not null references areas(id),
  is_leader        boolean not null default false,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- pay_periods
create table pay_periods (
  id          uuid primary key default gen_random_uuid(),
  label       text not null,
  start_date  date not null,
  end_date    date not null,
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  constraint no_overlap exclude using gist (daterange(start_date, end_date, '[]') with &&)
);

-- shift_logs
create table shift_logs (
  id             uuid primary key default gen_random_uuid(),
  employee_id    uuid not null references employees(id),
  pay_period_id  uuid not null references pay_periods(id),
  hours_worked   numeric(5,2) not null check (hours_worked > 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (employee_id, pay_period_id)
);

-- tip_pools
create table tip_pools (
  id             uuid primary key default gen_random_uuid(),
  pay_period_id  uuid not null unique references pay_periods(id),
  total_amount   numeric(10,2) not null check (total_amount > 0),
  currency       text not null default 'AUD',
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- distributions
create table distributions (
  id               uuid primary key default gen_random_uuid(),
  pay_period_id    uuid not null references pay_periods(id),
  employee_id      uuid not null references employees(id),
  area_share       numeric(10,4) not null,
  hours_share      numeric(10,4) not null,
  rate_multiplier  numeric(4,2) not null,
  gross_amount     numeric(10,2) not null,
  final_amount     numeric(10,2) not null,
  confirmed_at     timestamptz,
  created_at       timestamptz not null default now(),
  unique (pay_period_id, employee_id)
);

-- audit_logs
create table audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid not null references profiles(id),
  action      text not null check (action in ('create','update','delete')),
  table_name  text not null,
  record_id   uuid not null,
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);
```

### RLS Policies

```sql
-- Enable RLS on all tables
alter table profiles      enable row level security;
alter table areas         enable row level security;
alter table rate_config   enable row level security;
alter table employees     enable row level security;
alter table pay_periods   enable row level security;
alter table shift_logs    enable row level security;
alter table tip_pools     enable row level security;
alter table distributions enable row level security;
alter table audit_logs    enable row level security;

-- Helper function to get current user role
create or replace function current_user_role()
returns text language sql stable security definer as $$
  select role from profiles where id = auth.uid()
$$;

-- profiles: users can read their own; admins can read all
create policy "profiles_select" on profiles for select
  using (id = auth.uid() or current_user_role() = 'admin');

-- areas: all authenticated users can read; only admins can write
create policy "areas_select" on areas for select using (auth.uid() is not null);
create policy "areas_write"  on areas for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- rate_config: all authenticated users can read; only admins can write
create policy "rate_config_select" on rate_config for select using (auth.uid() is not null);
create policy "rate_config_write"  on rate_config for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- employees: all authenticated users can read; only admins can write
create policy "employees_select" on employees for select using (auth.uid() is not null);
create policy "employees_write"  on employees for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- pay_periods: all authenticated users can read; only admins can write
create policy "pay_periods_select" on pay_periods for select using (auth.uid() is not null);
create policy "pay_periods_write"  on pay_periods for all
  using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- shift_logs: all authenticated users can read; admins and managers can write
create policy "shift_logs_select" on shift_logs for select using (auth.uid() is not null);
create policy "shift_logs_write"  on shift_logs for all
  using (current_user_role() in ('admin','manager'))
  with check (current_user_role() in ('admin','manager'));

-- tip_pools: all authenticated users can read; admins and managers can write
create policy "tip_pools_select" on tip_pools for select using (auth.uid() is not null);
create policy "tip_pools_write"  on tip_pools for all
  using (current_user_role() in ('admin','manager'))
  with check (current_user_role() in ('admin','manager'));

-- distributions: all authenticated users can read; no direct client writes (Edge Function only)
create policy "distributions_select" on distributions for select using (auth.uid() is not null);

-- audit_logs: admins can read; all authenticated users can insert (trigger-driven); no updates/deletes
create policy "audit_logs_select" on audit_logs for select
  using (current_user_role() = 'admin');
create policy "audit_logs_insert" on audit_logs for insert
  with check (auth.uid() is not null);
```

### Audit Trigger Pattern

```sql
-- Generic audit trigger function
create or replace function audit_trigger_fn()
returns trigger language plpgsql security definer as $$
begin
  insert into audit_logs (actor_id, action, table_name, record_id, payload)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(new.id, old.id),
    jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
  );
  return coalesce(new, old);
end;
$$;

-- Apply to each audited table (example for employees)
create trigger employees_audit
  after insert or update or delete on employees
  for each row execute function audit_trigger_fn();
-- Repeat for: areas, rate_config, pay_periods, shift_logs, tip_pools, distributions
```

### TypeScript Types (generated from schema)

```typescript
// Auto-generated via `supabase gen types typescript`
// src/types/database.ts — abbreviated key types

export type EmploymentType = "full_time" | "part_time" | "casual";
export type PayPeriodStatus = "open" | "closed";
export type AuditAction = "create" | "update" | "delete";
export type UserRole = "admin" | "manager";

export interface Employee {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  employment_type: EmploymentType;
  area_id: string;
  is_leader: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Distribution {
  id: string;
  pay_period_id: string;
  employee_id: string;
  area_share: number;
  hours_share: number;
  rate_multiplier: number;
  gross_amount: number;
  final_amount: number;
  confirmed_at: string | null;
  created_at: string;
}
```

---

## Distribution Engine Algorithm

The distribution engine runs as a Supabase Edge Function (`/functions/v1/confirm-distribution`).

### Calculation Formula

For each active employee with a shift log entry in the pay period:

```
rate_multiplier = base_multiplier + (is_leader ? leader_bonus_multiplier : 0)
weighted_score  = area.percentage × hours_worked × rate_multiplier
```

After computing all weighted scores:

```
total_weighted_score = sum of all weighted_scores
gross_amount         = (weighted_score / total_weighted_score) × tip_pool.total_amount
final_amount         = gross_amount  (rounded to 2 decimal places)
```

Rounding is handled by distributing any remainder (due to floating-point) to the employee with the highest `weighted_score`.

### Edge Function Flow

```mermaid
sequenceDiagram
    participant Client
    participant EdgeFn as Edge Function
    participant DB as Postgres

    Client->>EdgeFn: POST /confirm-distribution { payPeriodId, preview: true }
    EdgeFn->>DB: fetch pay_period, tip_pool, shift_logs, employees, areas, rate_config
    EdgeFn->>EdgeFn: compute weighted scores + amounts
    EdgeFn-->>Client: { rows, totalAmount, warnings }

    Client->>EdgeFn: POST /confirm-distribution { payPeriodId, preview: false }
    EdgeFn->>DB: BEGIN transaction
    EdgeFn->>DB: INSERT distributions (all rows)
    EdgeFn->>DB: UPDATE pay_periods SET status = 'closed'
    EdgeFn->>DB: COMMIT
    EdgeFn-->>Client: { success: true }
```

---

## Supabase Realtime Integration

Realtime is used exclusively on the `shift_logs` table within the `PayPeriodDetailPage`.

```typescript
// src/hooks/useShiftLogRealtime.ts
export function useShiftLogRealtime(payPeriodId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`shift_logs:${payPeriodId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shift_logs",
          filter: `pay_period_id=eq.${payPeriodId}`,
        },
        () => {
          // Invalidate TanStack Query cache to trigger refetch
          queryClient.invalidateQueries({
            queryKey: ["shift_logs", payPeriodId],
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [payPeriodId, queryClient]);
}
```

---

## Client-Side Export

### CSV Export

```typescript
// src/services/export.ts
import Papa from "papaparse";

export function exportDistributionCSV(
  rows: DistributionRow[],
  filename: string,
) {
  const csv = Papa.unparse(
    rows.map((r) => ({
      full_name: r.employee.full_name,
      area: r.area.name,
      hours_worked: r.hours_worked,
      rate_multiplier: r.rate_multiplier,
      gross_amount: r.gross_amount,
      final_amount: r.final_amount,
    })),
  );
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
```

### PDF Export

```typescript
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function exportDistributionPDF(
  rows: DistributionRow[],
  meta: { label: string; totalAmount: number; date: string },
  filename: string,
) {
  const doc = new jsPDF();
  doc.text(`Distribution Report — ${meta.label}`, 14, 16);
  doc.text(
    `Total: $${meta.totalAmount.toFixed(2)} AUD  |  Date: ${meta.date}`,
    14,
    24,
  );
  autoTable(doc, {
    startY: 30,
    head: [["Name", "Area", "Hours", "Rate", "Gross", "Final"]],
    body: rows.map((r) => [
      r.employee.full_name,
      r.area.name,
      r.hours_worked,
      r.rate_multiplier,
      r.gross_amount.toFixed(2),
      r.final_amount.toFixed(2),
    ]),
  });
  doc.save(filename);
}
```

---

## State Management

| Concern                                    | Tool                        | Rationale                                                            |
| ------------------------------------------ | --------------------------- | -------------------------------------------------------------------- |
| Auth session + user role                   | Zustand `useAuthStore`      | Needs to be globally accessible, rarely changes                      |
| Server data (employees, pay periods, etc.) | TanStack Query              | Caching, background refetch, optimistic updates                      |
| Form state                                 | React Hook Form             | Validation, dirty tracking, minimal re-renders                       |
| Realtime shift log updates                 | TanStack Query invalidation | Keeps a single source of truth; Realtime triggers cache invalidation |

```typescript
// src/stores/authStore.ts
interface AuthState {
  session: Session | null
  role: UserRole | null
  setSession: (session: Session | null) => void
  setRole: (role: UserRole | null) => void
}
export const useAuthStore = create<AuthState>()(...)
```

---

## Error Handling

| Scenario                             | Handling                                                          |
| ------------------------------------ | ----------------------------------------------------------------- |
| Supabase query error                 | TanStack Query `error` state → toast notification with message    |
| Form validation failure              | React Hook Form inline field errors (no submit)                   |
| Area percentages ≠ 100%              | Client-side check before save; server-side check in DB constraint |
| Distribution sum mismatch            | Edge Function returns `warnings` array; UI blocks confirmation    |
| Pay period overlap                   | Postgres `EXCLUDE` constraint → PostgREST 409 → toast error       |
| Closed pay period mutation           | RLS + application-layer guard; returns 403 → toast error          |
| CSV import row error                 | Row-level validation; summary dialog lists skipped rows           |
| Unauthorized role                    | `current_user_role()` returns null → RLS denies → 403 → redirect  |
| No active employees for distribution | Edge Function pre-check → returns 400 with message                |

---

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

Property-based testing is applied here using **fast-check** (TypeScript). Each property test runs a minimum of 100 iterations. Tests are tagged with the format: `Feature: tips-management-system, Property N: <text>`.

---

### Property 1: Inactive employees are excluded from distribution

_For any_ set of employees with mixed `is_active` values and any valid tip pool, running the distribution engine should produce results containing only employees where `is_active` is true.

**Validates: Requirements 2.3, 8.1**

---

### Property 2: CSV import round-trip preserves employee data

_For any_ valid employee record, serializing it to a CSV row and parsing it back through the import parser should produce an equivalent employee record with all required fields intact.

**Validates: Requirements 2.6**

---

### Property 3: CSV import rejects rows with missing required fields

_For any_ CSV row where at least one of `full_name`, `employment_type`, or `area_id` is absent, the import validator should reject that row and include the row number and missing field name in the validation summary.

**Validates: Requirements 2.7**

---

### Property 4: Area percentage validation accepts only sets summing to 100

_For any_ array of area percentage values, the area percentage validator should accept the set if and only if the values sum to exactly 100, and reject it otherwise with an error message showing the actual total.

**Validates: Requirements 3.5, 3.6**

---

### Property 5: Pay period overlap detection

_For any_ pair of date ranges, the pay period creation validator should reject the new period if and only if its date range overlaps with an existing period, and accept it otherwise.

**Validates: Requirements 5.2**

---

### Property 6: Shift log hours_worked must be positive

_For any_ numeric value submitted as `hours_worked`, the validator should accept it if and only if the value is strictly greater than zero, and reject all values ≤ 0 with a validation error.

**Validates: Requirements 6.4**

---

### Property 7: Tip pool total_amount must be positive

_For any_ numeric value submitted as `total_amount`, the validator should accept it if and only if the value is strictly greater than zero, and reject all values ≤ 0 with a validation error.

**Validates: Requirements 7.3**

---

### Property 8: Distribution engine formula correctness and completeness

_For any_ valid set of inputs (active employees with shift logs, area percentages summing to 100, rate configs, and a positive tip pool total), the distribution engine should compute each employee's `final_amount` according to the formula `(area.percentage × hours_worked × rate_multiplier) / total_weighted_score × total_amount`, and each result row should contain all intermediate fields: `area_share`, `hours_share`, `rate_multiplier`, `gross_amount`, and `final_amount`.

**Validates: Requirements 8.1, 8.2**

---

### Property 9: Distribution sum conservation

_For any_ valid distribution calculation, the sum of all employee `final_amount` values should equal the tip pool `total_amount` within a tolerance of ±$0.01.

**Validates: Requirements 8.4**

---

### Property 10: CSV export round-trip preserves distribution data

_For any_ set of distribution rows, exporting to CSV and parsing the result back should produce rows where each employee's `full_name`, `area`, `hours_worked`, `rate_multiplier`, `gross_amount`, and `final_amount` match the original values.

**Validates: Requirements 9.4**

---

### Property 11: Audit log entry created for every mutation with all required fields

_For any_ create, update, or delete operation on an audited table (`employees`, `areas`, `rate_config`, `pay_periods`, `shift_logs`, `tip_pools`, `distributions`), the `audit_logs` table should contain exactly one new entry with all required fields present: `actor_id`, `action`, `table_name`, `record_id`, `payload` (with `before`/`after`), and `created_at`.

**Validates: Requirements 11.1, 11.2**

---

## Testing Strategy

### Unit Tests (Vitest)

Focus on pure logic:

- Distribution engine calculation function (isolated, no DB)
- CSV row validation logic (import parser)
- Area percentage sum validation
- `hours_worked` and `total_amount` validators
- Export formatting functions

### Property-Based Tests (fast-check)

See Correctness Properties section. Each property maps to a `fast-check` test running minimum 100 iterations.

### Integration Tests (Vitest + Supabase local)

- RLS policy enforcement per role (admin vs manager)
- Audit trigger fires on each mutated table
- Pay period overlap constraint
- Distribution atomic commit (confirm sets pay period to closed)
- Realtime subscription delivers shift log changes

### E2E Tests (Playwright)

- Login → dashboard flow
- Full distribution workflow: create pay period → log shifts → enter tip pool → preview → confirm → export
- CSV import with valid and invalid rows
- Admin-only route access denied for manager role
