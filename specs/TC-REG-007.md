# TC-REG-007: Clear Filters resets results

## Test Scenarios

### 1. Advanced Search & Saved Filters

**Seed:** `tests/seed.spec.ts`

#### 1.1. Clear Filters resets results

**File:** `tests/excel/TC-REG-007.spec.ts`

**Priority:** Medium

**Steps:**
  1. Apply one or more filters.
  2. Click 'Clear Filters'.
    - expect: All filters are removed and all action items are displayed.
