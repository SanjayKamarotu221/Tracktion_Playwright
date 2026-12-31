# TC-SMO-015: Generate a status report with filters

## Test Scenarios

### 1. Manager Status Report

**Seed:** `tests/seed.spec.ts`

#### 1.1. Generate a status report with filters

**File:** `tests/excel/TC-SMO-015.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Manager.
  2. Filter by person, status, priority, category, and due date.
  3. Generate the report.
    - expect: Report generates showing summary counts and completion percentage for the filtered data.
