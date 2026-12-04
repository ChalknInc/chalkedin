// [GenAI Use] Prompt: "Set up playwright for the teacher onboarding test: testing a user to sign up as a teacher, check to see if code box is there, try a bad teacher code, enter a real generated code, create a class as a teacher, and see the join code of the class."
// [GenAI Use] LLM Response Start
const { test, expect } = require('@playwright/test');
const { pool, createTeacherCode, deleteTeacher } = require('./db');

const username = `e2e_teacher_${Date.now()}`;
const password = 'Testpass123!';
let code;

test.beforeAll(async () => {
  code = await createTeacherCode();
});

test.afterAll(async () => {
  await deleteTeacher(username, code);
  await pool.end();
});

test('a new teacher signs up, activates with a teacher code and creates a class', async ({ page }) => {
  // Sign up as a teacher.
  await page.goto('/signup');
  await page.getByRole('radio', { name: 'Teacher' }).check();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm Password').fill(password);
  await page.getByLabel('Who is your childhood favorite superhero?').fill('spider-man');
  await page.getByRole('button', { name: 'Sign Up' }).click();

  // Skip profile setup, which sends teachers to their dashboard.
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page).toHaveURL(/\/teacher-dashboard$/);

  // A new teacher is inactive: they see the activation box and can't create classes yet.
  await expect(page.getByRole('heading', { name: 'Activate your teacher account' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create class' })).toHaveCount(0);

  // A wrong code is refused.
  await page.getByLabel('Activation key').fill('BADCODE1');
  await page.getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByRole('alert')).toHaveText('That code is invalid, used or expired');

  // The real code activates the account.
  await page.getByLabel('Activation key').fill(code);
  await page.getByRole('button', { name: 'Activate' }).click();
  await expect(page.getByRole('heading', { name: 'Your classes' })).toBeVisible();

  // Create a class and see its 8-character join code in the list.
  await page.getByRole('button', { name: 'Create class' }).click();
  await page.getByLabel('Class name').fill('E2E Algebra');
  await page.getByRole('button', { name: 'Submit' }).click();
  const row = page.getByRole('row', { name: /E2E Algebra/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole('cell').nth(1)).toHaveText(/^[0-9A-F]{8}$/);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I followed the teacher onboarding test requirements and watched it run in a visible browser, and checked that it fails when new teachers can skip activation (FORCE_ACTIVE_FOR_TESTING set to true), so it catches that bug.
