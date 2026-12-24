# TC-SMO-047: User edits an existing ticket

## Test Scenarios

### 1. Enable Add, Edit, and Delete Actions in My Tickets Module

**Seed:** `tests/seed.spec.ts`

#### 1.1. User edits an existing ticket

**File:** `tests/excel/TC-SMO-047.spec.ts`

**Priority:** Medium

**Steps:**
  1. Open an existing ticket and modify permitted details.
  2. Save.
    - expect: Changes are saved; list refreshes; success message is displayed.
