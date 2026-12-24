# TC-SMO-028: Admin views only projects they are involved in

## Test Scenarios

### 1. Controlled access to project and user management for admin role

**Seed:** `tests/seed.spec.ts`

#### 1.1. Admin views only projects they are involved in

**File:** `tests/excel/TC-SMO-028.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Admin.
  2. View the Projects list.
    - expect: Only projects the Admin is involved in are shown.
