# TC-SMO-017: Add checklist items and track live progress

## Test Scenarios

### 1. Sub-tasks / Checklist

**Seed:** `tests/seed.spec.ts`

#### 1.1. Add checklist items and track live progress

**File:** `tests/excel/TC-SMO-017.spec.ts`

**Priority:** High

**Steps:**
  1. Open an action item.
  2. Add multiple checklist items.
  3. Check/uncheck some items.
    - expect: Checklist items are added; parent item shows live progress count (e.g., '3/5 done').
