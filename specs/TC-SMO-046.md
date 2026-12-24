# TC-SMO-046: Clicking a status card filters the task list correctly

## Test Scenarios

### 1. Filter Personal Tasks Based on Status Cards

**Seed:** `tests/seed.spec.ts`

#### 1.1. Clicking a status card filters the task list correctly

**File:** `tests/excel/TC-SMO-046.spec.ts`

**Priority:** High

**Steps:**
  1. On Personal Tasks, click the Pending card, then the In Progress card, then the Completed card, then the Overdue card.
    - expect: Each click filters the list to show only tasks matching that status; the Overdue card shows only tasks past due and not completed; displayed count matches the filtered records.
