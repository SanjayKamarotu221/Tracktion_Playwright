# TC-REG-001: Admin cannot change status before required Action Items are completed

## Test Scenarios

### 1. Restrict Project Update Health and Status Access by User Role

**Seed:** `tests/seed.spec.ts`

#### 1.1. Admin cannot change status before required Action Items are completed

**File:** `tests/excel/TC-REG-001.spec.ts`

**Priority:** Medium

**Steps:**
  1. Log in as Admin.
  2. Open a project with incomplete required Action Items.
  3. Attempt to change Project Update Health status.
    - expect: System prevents the status change / dropdown is disabled or validation message is shown until required Action Items are completed.
