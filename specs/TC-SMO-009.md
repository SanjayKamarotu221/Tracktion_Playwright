# TC-SMO-009: Set Repeat (Daily/Weekly/Monthly) on an individually-assigned item

## Test Scenarios

### 1. Recurring Action Items

**Seed:** `tests/seed.spec.ts`

#### 1.1. Set Repeat (Daily/Weekly/Monthly) on an individually-assigned item

**File:** `tests/excel/TC-SMO-009.spec.ts`

**Priority:** High

**Steps:**
  1. Create (and separately edit) an individually-assigned action item.
  2. Set Repeat to Daily; repeat for Weekly and Monthly.
    - expect: Item saves successfully with the selected recurrence for each option.
