# TC-SMO-044: Group dropdown shows member count and first 8 members

## Test Scenarios

### 1. Display Group Members in Action Item Assignment Dropdown

**Seed:** `tests/seed.spec.ts`

#### 1.1. Group dropdown shows member count and first 8 members

**File:** `tests/excel/TC-SMO-044.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Super Admin, Admin, or Manager.
  2. Open the Group dropdown while creating/editing an action item and select a group with up to 8 members.
    - expect: Group name and total member count are shown; up to the first 8 members display with names and profile initials.
