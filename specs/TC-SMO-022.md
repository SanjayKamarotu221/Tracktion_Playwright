# TC-SMO-022: Admin/Manager edits Group Assignment details globally

## Test Scenarios

### 1. Group assignments edit and links option should be global

**Seed:** `tests/seed.spec.ts`

#### 1.1. Admin/Manager edits Group Assignment details globally

**File:** `tests/excel/TC-SMO-022.spec.ts`

**Priority:** High

**Steps:**
  1. Log in as Admin or Manager.
  2. Open a Group Assignment and use the Edit option to update details.
    - expect: Edit option is available; changes are reflected for all members under that assignment.
