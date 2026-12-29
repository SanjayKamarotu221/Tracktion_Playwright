# TC-SMO-020: Create an action item with 'No End Date' selected

## Test Scenarios

### 1. Add 'No End Date' Option for Action Items

**Seed:** `tests/seed.spec.ts`

#### 1.1. Create an action item with 'No End Date' selected

**File:** `tests/excel/TC-SMO-020.spec.ts`

**Priority:** High

**Steps:**
  1. Open the action item creation form.
  2. Select 'No End Date'.
  3. Submit without an end date.
    - expect: End Date field is not mandatory; action item is created successfully without an end date.
