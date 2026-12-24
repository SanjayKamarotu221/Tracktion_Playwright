# TC-SMO-023: Admin/Manager assigns Lead role on a project; Lead performs project actions

## Test Scenarios

### 1. Multi-Role Support (Manager, Lead, Admin)

**Seed:** `tests/seed.spec.ts`

#### 1.1. Admin/Manager assigns Lead role on a project; Lead performs project actions

**File:** `tests/excel/TC-SMO-023.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Admin/Manager and assign a user as Lead on a project.
  2. Log in as that Lead user.
  3. Create, edit, delete action items in the project; assign to anyone on the project; change status; add members; post updates.
    - expect: Lead role is assigned without changing the user's company-wide role; Lead can perform all listed in-project actions successfully.
