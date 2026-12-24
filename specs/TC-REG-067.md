# TC-REG-067: Role filter for members, combined with search

## Test Scenarios

### 1. Improve Member Selection in Manage Groups

**Seed:** `tests/seed.spec.ts`

#### 1.1. Role filter for members, combined with search

**File:** `tests/excel/TC-REG-067.spec.ts`

**Priority:** Medium

**Steps:**
  1. Apply a role filter (Employee/Manager/Admin).
  2. Combine with search text.
    - expect: Member list updates to the selected role filter and search combination.
