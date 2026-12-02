// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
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
