# TC-SMO-016: Add a valid supporting link to an action item

## Test Scenarios

### 1. Attach supporting links to action items

**Seed:** `tests/seed.spec.ts`

#### 1.1. Add a valid supporting link to an action item

**File:** `tests/excel/TC-SMO-016.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Admin or Manager.
  2. Open an action item and add a supporting link with a valid URL.
    - expect: Link is saved and displayed as a clickable link in the Action Item details.
