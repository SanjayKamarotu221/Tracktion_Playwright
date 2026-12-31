# TC-SMO-021: Type-ahead search in Assign To and Project fields

## Test Scenarios

### 1. Search in 'Assign To' & 'Project' Fields

**Seed:** `tests/seed.spec.ts`

#### 1.1. Type-ahead search in Assign To and Project fields

**File:** `tests/excel/TC-SMO-021.spec.ts`

**Priority:** High

**Steps:**
  1. Open the action item create/edit form.
  2. Type a partial name in Assign To.
  3. Type a partial name in Project.
    - expect: Each field filters to matching users/groups or projects without manual scrolling.
