# TC-REG-002: Employee/Manager cannot bypass restriction via direct action

## Test Scenarios

### 1. Restrict Project Update Health and Status Access by User Role

**Seed:** `tests/seed.spec.ts`

#### 1.1. Employee/Manager cannot bypass restriction via direct action

**File:** `tests/excel/TC-REG-002.spec.ts`

**Priority:** Medium

**Steps:**
  1. Log in as Employee or Manager.
  2. Attempt to trigger the status-change action directly (e.g., via API call or browser dev tools).
    - expect: Request is rejected; role-based restriction is enforced at the backend, not just hidden in UI.
