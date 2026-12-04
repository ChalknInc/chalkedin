// [GenAI Use] Prompt: "Write a Playwright e2e test for the full student flow: sign up as TestStudent, fill in the profile, join a class (wrong code first), submit an assignment, then open the grades page from a link in the Assignments tab. Fail on any missing button or error message. Create the class and assignment through the API as a seed teacher, and clean up the student and their work afterwards."
// [GenAI Use] LLM Response Start
const path = require('path')
const { test, expect } = require('@playwright/test')

// Cleanup uses the same local database as the server, with the server's settings.
process.loadEnvFile(path.join(__dirname, '..', 'server', '.env'))
const pool = require('../server/src/db')

const STUDENT = { username: 'TestStudent', password: 'Password123!', securityAnswer: 'Spider-Man' }
// The sign up page asks this, and the answer is used to reset a forgotten password.
const SECURITY_QUESTION = 'Who is your childhood favorite superhero?'
// Profile fields by their label on the form.
const PROFILE = {
  'Display name': 'Test Student',
  Pronouns: 'they/them',
  School: 'Westwood High School',
  Bio: 'I like biology and drawing.',
}
// A dummy teacher from db/seed.sql. They're already active, so they can create classes.
const TEACHER = { username: 'ms_rivera', password: 'password123' }
const ASSIGNMENT_TITLE = 'Cell organelles paragraph'

// The class the teacher makes for this run: { id, name, join_code }.
let course

// Deletes the test student with their enrollments and submissions. Does nothing if they don't exist.
async function deleteTestStudent() {
  const studentIds = 'select id from users where username = ?'
  await pool.execute(`delete from submissions where student_id in (${studentIds})`, [STUDENT.username])
  await pool.execute(`delete from enrollments where student_id in (${studentIds})`, [STUDENT.username])
  await pool.execute('delete from users where username = ?', [STUDENT.username])
}

// Deletes a class with its assignments, enrollments and submissions.
async function deleteClass(classId) {
  const assignmentIds = 'select id from assignments where class_id = ?'
  await pool.execute(`delete from submissions where assignment_id in (${assignmentIds})`, [classId])
  await pool.execute('delete from enrollments where class_id = ?', [classId])
  await pool.execute('delete from assignments where class_id = ?', [classId])
  await pool.execute('delete from classes where id = ?', [classId])
}

// Fails the test if the page shows an error message or the browser hit a JavaScript error.
async function expectNoErrors(page, pageErrors) {
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(pageErrors).toEqual([])
}

// Before the test: remove a test student left behind by a run that stopped early, then have the
// teacher make a class with an assignment due in a week, through the same API the app uses.
test.beforeAll(async ({ playwright }, testInfo) => {
  await deleteTestStudent()

  const teacher = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL })
  await expect(await teacher.post('/api/auth/login', { data: TEACHER })).toBeOK()

  const classResponse = await teacher.post('/api/classes', { data: { name: `E2E class ${Date.now()}` } })
  await expect(classResponse).toBeOK()
  course = (await classResponse.json()).class

  const assignmentResponse = await teacher.post(`/api/classes/${course.id}/assignments`, {
    data: {
      title: ASSIGNMENT_TITLE,
      description: 'Write a paragraph about your favorite cell organelle.',
      due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      points_possible: 10,
    },
  })
  await expect(assignmentResponse).toBeOK()
  await teacher.dispose()
})

// After the test, whether it passed or failed: delete the student, their work and the class.
test.afterAll(async () => {
  await deleteTestStudent()
  if (course) await deleteClass(course.id)
  await pool.end()
})

test('a new student signs up, sets up their profile, joins a class, submits an assignment and opens their grades', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await test.step('sign up as a student', async () => {
    await page.goto('/signup')
    await expect(page.getByRole('button', { name: 'Sign Up' })).toBeVisible()

    await page.getByRole('radio', { name: 'Student' }).check()
    await page.getByLabel('Username', { exact: true }).fill(STUDENT.username)
    await page.getByLabel('Password', { exact: true }).fill(STUDENT.password)
    await page.getByLabel('Confirm Password', { exact: true }).fill(STUDENT.password)
    await page.getByLabel(SECURITY_QUESTION, { exact: true }).fill(STUDENT.securityAnswer)
    await page.getByRole('button', { name: 'Sign Up' }).click()

    await expect(page).toHaveURL(/\/profile\?setup=1$/)
  })

  await test.step('fill in the profile', async () => {
    await expect(page.getByText('Welcome! Tell us a bit about yourself.')).toBeVisible()
    for (const [label, value] of Object.entries(PROFILE)) {
      await page.getByLabel(label, { exact: true }).fill(value)
    }
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page).toHaveURL(/\/dashboard$/)
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expectNoErrors(page, pageErrors)
  })

  await test.step('try a join code that no class has', async () => {
    await page.getByLabel('Join code', { exact: true }).fill('NOTACODE')
    await page.getByRole('button', { name: 'Join' }).click()

    await expect(page.getByRole('alert')).toHaveText('No class has that code')
    await expect(page.getByRole('link', { name: course.name })).toHaveCount(0)
  })

  await test.step('join the class with its code', async () => {
    await page.getByLabel('Join code', { exact: true }).fill(course.join_code)
    await page.getByRole('button', { name: 'Join' }).click()

    // The loading animation also leaves a "ChalkedIn loaded" status on the page, so pick the join message.
    await expect(page.getByRole('status').filter({ hasText: 'You joined' })).toHaveText(`You joined ${course.name}.`)
    await expect(page.getByRole('table').getByRole('link', { name: course.name })).toBeVisible()
    await expectNoErrors(page, pageErrors)
  })

  await test.step('open the class, which starts on the Assignments tab', async () => {
    await page.getByRole('table').getByRole('link', { name: course.name }).click()

    await expect(page).toHaveURL(new RegExp(`/classes/${course.id}$`))
    await expect(page.getByRole('heading', { level: 1, name: course.name })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Assignments' })).toHaveAttribute('aria-selected', 'true')
  })

  await test.step('submit the assignment', async () => {
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: ASSIGNMENT_TITLE }) })
    await expect(card.getByText('Not submitted')).toBeVisible()

    await card.getByLabel('Your answer', { exact: true }).fill('Mitochondria turn food into energy the cell can use.')
    await card.getByRole('button', { name: 'Submit' }).click()

    await expect(card.getByText(/^Submitted /)).toBeVisible()
    await expect(card.getByRole('button', { name: 'Resubmit' })).toBeVisible()
    await expectNoErrors(page, pageErrors)
  })

  await test.step('open the grades page from the Assignments tab', async () => {
    // The Assignments tab has no grades link yet, so the test fails here until one is added.
    const gradesLink = page.getByRole('tabpanel').getByRole('link', { name: /grades/i })
    await expect(gradesLink).toBeVisible()
    await gradesLink.click()

    await expect(page).toHaveURL(new RegExp(`/classes/${course.id}/grades$`))
    await expect(page.getByRole('heading', { name: 'My Grades' })).toBeVisible()
    await expect(page.getByText(`Class: ${course.name}`)).toBeVisible()
    await expect(page.getByRole('row', { name: new RegExp(ASSIGNMENT_TITLE) })).toContainText('Not graded yet')
    await expectNoErrors(page, pageErrors)
  })
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: This is the e2e test file written for playwright to confirm the signup, join class, assignment submission, and view grades functionality. After reading through, the tests seem reasonable.

