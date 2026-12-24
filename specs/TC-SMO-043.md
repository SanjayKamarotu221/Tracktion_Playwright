# TC-SMO-043: Edit Assignee (individual to individual, and individual to group) on an existing item

## Test Scenarios

### 1. Edit Assignee and Assignment Type

**Seed:** `tests/seed.spec.ts`

#### 1.1. Edit Assignee (individual to individual, and individual to group) on an existing item

**File:** `tests/excel/TC-SMO-043.spec.ts`

**Priority:** High

**Steps:**
  1. Log in (data-driven per role allowed to edit).
  2. Open an existing individually-assigned item and change the Assignee; save.
  3. Change Assignment Type to Group, pick an eligible group; save.
    - expect: Each change is saved and shown correctly in the item details; only eligible groups are offered.
