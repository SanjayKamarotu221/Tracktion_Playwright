# TC-SMO-033: Deactivate a user via confirmation pop-up, see Deactivated status, then re-activate

## Test Scenarios

### 1. Deactivate / Activate Users

**Seed:** `tests/seed.spec.ts`

#### 1.1. Deactivate a user via confirmation pop-up, see Deactivated status, then re-activate

**File:** `tests/excel/TC-SMO-033.spec.ts`

**Priority:** High

**Steps:**
  1. Log in (data-driven: Admin, Super Admin) and open Users.
  2. Click Deactivate on a user and confirm.
  3. Check the user's status in the list.
  4. Click Activate on that user.
  5. Log in as the re-activated user.
    - expect: Confirmation pop-up appears; success message shown; user is listed as 'Deactivated'; after Activate the status is Active and the user can log in per their role.
