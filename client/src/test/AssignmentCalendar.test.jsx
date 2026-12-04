// @vitest-environment jsdom
// [GenAI Use] Prompt: "Write tests for the assignment calendar. It should open on the current month, mark today, show each assignment on its due date with its class, and let you go to the next and previous months. Test cases like Homework 1 due Dec 15 showing on the 15th, clicking Next to get January 2027, a missing assignment showing Missing, and the today mark moving to the next day after midnight."
// [GenAI Use] LLM Response Start
import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import AssignmentCalendar from '../components/AssignmentCalendar.jsx'

afterEach(cleanup)

// "Today" for every test, so the calendar always opens on December 2026.
const today = new Date(2026, 11, 2)

// A due date at 11:59 PM local time, like the assignment form sends.
// Built from local time so the tests pass in any time zone.
function due(year, monthIndex, day) {
  return new Date(year, monthIndex, day, 23, 59, 59).toISOString()
}

// An assignment like GET /api/classes/todo returns.
function assignment(fields) {
  return {
    id: 1,
    class_id: 7,
    class_name: 'CS 35L',
    title: 'Homework 1',
    due_date: due(2026, 11, 15),
    points_possible: 100,
    status: 'to_do',
    ...fields,
  }
}

function renderCalendar(assignments) {
  render(
    <MemoryRouter>
      <AssignmentCalendar assignments={assignments} today={today} />
    </MemoryRouter>,
  )
}

// The cell for one day of the shown month, e.g. dayCell('December 15, 2026').
function dayCell(label) {
  return screen.getByRole('listitem', { name: label })
}

test('opens on the current month', () => {
  renderCalendar([])

  expect(screen.getByRole('heading', { name: 'December 2026' })).toBeTruthy()
  expect(dayCell('December 1, 2026')).toBeTruthy()
  expect(dayCell('December 31, 2026')).toBeTruthy()
  expect(screen.queryByRole('listitem', { name: 'January 1, 2027' })).toBeNull()
})

test('marks today', () => {
  renderCalendar([])

  expect(dayCell('December 2, 2026').getAttribute('aria-current')).toBe('date')
  expect(dayCell('December 3, 2026').getAttribute('aria-current')).toBeNull()
})

test('shows an assignment on the day it is due, with its class', () => {
  renderCalendar([assignment({ title: 'Essay 1', class_name: 'English 4W', due_date: due(2026, 11, 15) })])

  const cell = dayCell('December 15, 2026')
  expect(within(cell).getByText('Essay 1')).toBeTruthy()
  expect(within(cell).getByText('English 4W')).toBeTruthy()
  expect(within(dayCell('December 14, 2026')).queryByText('Essay 1')).toBeNull()
})

test('shows assignments from different classes due the same day', () => {
  renderCalendar([
    assignment({ id: 1, title: 'Lab 3', class_id: 7, class_name: 'CS 35L' }),
    assignment({ id: 2, title: 'Problem set 5', class_id: 9, class_name: 'Math 33A' }),
  ])

  const cell = dayCell('December 15, 2026')
  expect(within(cell).getByText('Lab 3')).toBeTruthy()
  expect(within(cell).getByText('Problem set 5')).toBeTruthy()
})

test('next and previous move between months', async () => {
  const user = userEvent.setup()
  renderCalendar([assignment({ title: 'Final project', due_date: due(2027, 0, 8) })])

  expect(screen.queryByText('Final project')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Next month' }))
  expect(screen.getByRole('heading', { name: 'January 2027' })).toBeTruthy()
  expect(within(dayCell('January 8, 2027')).getByText('Final project')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'Previous month' }))
  await user.click(screen.getByRole('button', { name: 'Previous month' }))
  expect(screen.getByRole('heading', { name: 'November 2026' })).toBeTruthy()
  expect(dayCell('November 30, 2026')).toBeTruthy()
})

test('today is only marked in its own month', async () => {
  const user = userEvent.setup()
  renderCalendar([])

  await user.click(screen.getByRole('button', { name: 'Next month' }))
  expect(dayCell('January 2, 2027').getAttribute('aria-current')).toBeNull()
})

test('says when nothing is due in the shown month', async () => {
  const user = userEvent.setup()
  renderCalendar([assignment({ due_date: due(2026, 11, 15) })])

  expect(screen.queryByText('Nothing due this month.')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Next month' }))
  expect(screen.getByText('Nothing due this month.')).toBeTruthy()
})

test('each assignment links to its class page assignments tab', () => {
  renderCalendar([assignment({ title: 'Lab 3', class_id: 7 })])

  const link = screen.getByRole('link', { name: /Lab 3/ })
  expect(link.getAttribute('href')).toBe('/classes/7?tab=assignments')
})

test('shows whether each assignment is missing, submitted or graded', () => {
  renderCalendar([
    assignment({ id: 1, title: 'Quiz 1', due_date: due(2026, 11, 1), status: 'missing' }),
    assignment({ id: 2, title: 'Quiz 2', due_date: due(2026, 11, 10), status: 'submitted' }),
    assignment({ id: 3, title: 'Quiz 3', due_date: due(2026, 11, 11), status: 'graded' }),
    assignment({ id: 4, title: 'Quiz 4', due_date: due(2026, 11, 12), status: 'to_do' }),
  ])

  expect(within(dayCell('December 1, 2026')).getByText('Missing')).toBeTruthy()
  expect(within(dayCell('December 10, 2026')).getByText('Submitted')).toBeTruthy()
  expect(within(dayCell('December 11, 2026')).getByText('Graded')).toBeTruthy()
  const toDoCell = within(dayCell('December 12, 2026'))
  expect(toDoCell.queryByText('Missing')).toBeNull()
  expect(toDoCell.queryByText('Submitted')).toBeNull()
  expect(toDoCell.queryByText('Graded')).toBeNull()
})

test('assignments with no due date are listed under the calendar', () => {
  renderCalendar([assignment({ title: 'Reading log', class_id: 9, due_date: null })])

  const section = screen.getByRole('region', { name: 'No due date' })
  expect(within(section).getByText('Reading log')).toBeTruthy()
  expect(within(section).getByRole('link', { name: /Reading log/ }).getAttribute('href')).toBe(
    '/classes/9?tab=assignments',
  )
})

test('the no due date list is hidden when every assignment has a due date', () => {
  renderCalendar([assignment({})])

  expect(screen.queryByRole('region', { name: 'No due date' })).toBeNull()
})

test('moves the today mark when the clock passes midnight', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  try {
    vi.setSystemTime(new Date(2026, 11, 2, 23, 59, 0))
    render(
      <MemoryRouter>
        <AssignmentCalendar assignments={[]} />
      </MemoryRouter>,
    )
    expect(dayCell('December 2, 2026').getAttribute('aria-current')).toBe('date')

    act(() => vi.advanceTimersByTime(2 * 60 * 1000))

    expect(dayCell('December 3, 2026').getAttribute('aria-current')).toBe('date')
    expect(dayCell('December 2, 2026').getAttribute('aria-current')).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests are comprehensive.
