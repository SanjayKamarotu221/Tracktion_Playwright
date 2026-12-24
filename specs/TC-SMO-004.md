# TC-SMO-004: Employee views assigned item, updates status, and it syncs to Manager portal

## Test Scenarios

### 1. Creating Action Items

**Seed:** `tests/seed.spec.ts`

#### 1.1. Employee views assigned item, updates status, and it syncs to Manager portal

**File:** `tests/excel/TC-SMO-004.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as the assigned Employee and open the new item.
  2. Verify Description, Status, Checklist and Jira link(s) are visible.
  3. Change status Pending > In Progress > Completed.
  4. Log in as Manager and view the same item.
    - expect: Employee sees all item details; status updates immediately at each step; Manager portal reflects the updated status.
