# TC-REG-036: Edit and delete checklist items

## Test Scenarios

### 1. Sub-tasks / Checklist

**Seed:** `tests/seed.spec.ts`

#### 1.1. Edit and delete checklist items

**File:** `tests/excel/TC-REG-036.spec.ts`

**Priority:** Medium

**Steps:**
  1. Edit an existing checklist item's text.
  2. Delete a checklist item.
    - expect: Edits save correctly; deleted item is removed from the list and progress count updates.
