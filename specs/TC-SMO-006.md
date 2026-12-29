# TC-SMO-006: Search action items by title and filter by due date range

## Test Scenarios

### 1. Advanced Search & Saved Filters

**Seed:** `tests/seed.spec.ts`

#### 1.1. Search action items by title and filter by due date range

**File:** `tests/excel/TC-SMO-006.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as any user.
  2. Enter text in the title search field.
  3. Clear it and apply a From-To due date range filter.
  4. Apply both together.
    - expect: Title search shows matching titles; date filter shows only items due within the range; combined shows only items matching both.
