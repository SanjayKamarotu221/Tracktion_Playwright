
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
};
