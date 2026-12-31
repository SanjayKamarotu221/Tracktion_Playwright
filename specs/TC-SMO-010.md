# TC-SMO-010: Completing a recurring item auto-creates the next Pending occurrence with notification

## Test Scenarios

### 1. Recurring Action Items

**Seed:** `tests/seed.spec.ts`

#### 1.1. Completing a recurring item auto-creates the next Pending occurrence with notification

**File:** `tests/excel/TC-SMO-010.spec.ts`

**Priority:** High

**Steps:**
  1. Mark a recurring action item as Completed (data-driven: Daily, Weekly, Monthly).
    - expect: A new Pending item is created with the same title/description/priority/assignee/project/recurrence; due date advances (Daily +1 day, Weekly +1 week, Monthly +1 month); assignee is notified.
