# TC-SMO-031: Admin creates a custom role and assigns it to a user

## Test Scenarios

### 1. Custom User Roles

**Seed:** `tests/seed.spec.ts`

#### 1.1. Admin creates a custom role and assigns it to a user

**File:** `tests/excel/TC-SMO-031.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Admin and go to Role Management.
  2. Create a role with a unique name and defined permissions.
  3. Create/update a user and select the new role.
    - expect: Role appears in the roles list; user is saved with the role and receives its permissions.
