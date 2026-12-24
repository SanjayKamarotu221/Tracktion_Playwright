# TC-REG-063: Cancelling the pop-up leaves the user unchanged

## Test Scenarios

### 1. Display Confirmation Pop-Up Before Deactivating a User (Admin Role)

**Seed:** `tests/seed.spec.ts`

#### 1.1. Cancelling the pop-up leaves the user unchanged

**File:** `tests/excel/TC-REG-063.spec.ts`

**Priority:** Medium

**Steps:**
  1. Click Deactivate User.
  2. Click Cancel/No on the confirmation pop-up.
    - expect: Pop-up closes without deactivating; user's status remains unchanged.
