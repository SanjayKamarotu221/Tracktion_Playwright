
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env variable: ${name}. Check your .env file`);
  return value;
}

export const validUser = {
  get email() { return required('USER_EMAIL'); },
  get password() { return required('USER_PASSWORD'); },
};

export const adminUser = {
  get email() { return required('ADMIN_EMAIL'); },
  get password() { return required('ADMIN_PASSWORD'); },
  /** Name shown in the app for the Admin account, e.g. as project owner. */
  get name() { return required('ADMIN_NAME'); },
};

export const employeeUser = {
  get email() { return required('EMPLOYEE_EMAIL'); },
  get password() { return required('EMPLOYEE_PASSWORD'); },
};

export const managerUser = {
  get email() { return required('MANAGER_EMAIL'); },
  get password() { return required('MANAGER_PASSWORD'); },
};

/** USER_EMAIL is the Super Admin account in QA (it lands on "Super Admin Dashboard"). */
export const superAdminUser = validUser;

export type Credentials = { readonly email: string; readonly password: string };

/** True when both <PREFIX>_EMAIL and <PREFIX>_PASSWORD are set. */
export function hasCredentials(prefix: string): boolean {
  return !!process.env[`${prefix}_EMAIL`] && !!process.env[`${prefix}_PASSWORD`];
}

/** Optional: Lead account. Tests that use it skip when LEAD_EMAIL/LEAD_PASSWORD are not set. */
export const leadUser = {
  get email() { return required('LEAD_EMAIL'); },
  get password() { return required('LEAD_PASSWORD'); },
};

/**
 * Leadership dashboard viewer. Uses LEADERSHIP_EMAIL/LEADERSHIP_PASSWORD when set,
 * otherwise the Admin account (the only QA role that currently has the Leadership page).
 */
export const leadershipUser = {
  get email() { return hasCredentials('LEADERSHIP') ? required('LEADERSHIP_EMAIL') : adminUser.email; },
  get password() { return hasCredentials('LEADERSHIP') ? required('LEADERSHIP_PASSWORD') : adminUser.password; },
};

/** The only account tests may change (deactivate, role, profile). Other tests must not log in with it. */
export const targetUser = {
  get email() { return required('TARGET_EMAIL'); },
  get password() { return required('TARGET_PASSWORD'); },
};
