// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import NavBar from '../components/NavBar.jsx'

afterEach(() => {
  cleanup()
})

const alex = { id: 2, username: 'alex_kim', role: 'student' }
const rivera = { id: 7, username: 'ms_rivera', role: 'teacher' }

// Renders the nav bar for `user` as if the address bar shows `path`.
function renderNavBar(user, path = '/dashboard') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <NavBar user={user} />
    </MemoryRouter>,
  )
}

test("a student's Dashboard link goes to the student dashboard", () => {
  renderNavBar(alex)
  expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/dashboard')
})

test("a teacher's Dashboard link goes to the teacher dashboard", () => {
  renderNavBar(rivera, '/teacher-dashboard')
  expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('href')).toBe('/teacher-dashboard')
})

test('the nav bar links to your profile and shows your username', () => {
  renderNavBar(alex)
  expect(screen.getByRole('link', { name: 'My profile' }).getAttribute('href')).toBe('/profile')
  expect(screen.getByText('alex_kim')).toBeTruthy()
})

test('the link for the page you are on is marked as the current page', () => {
  renderNavBar(alex, '/profile')
  expect(screen.getByRole('link', { name: 'My profile' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBeNull()
})

test("My profile is not marked current on someone else's profile", () => {
  renderNavBar(alex, '/profile/7')
  expect(screen.getByRole('link', { name: 'My profile' }).getAttribute('aria-current')).toBeNull()
})

test('with no one logged in it only offers Log in', () => {
  renderNavBar(null)
  expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
  expect(screen.queryByRole('link', { name: 'Dashboard' })).toBeNull()
})

test('while the user is loading it shows only the name, not Log in', () => {
  renderNavBar(undefined)
  expect(screen.getByText('ChalkedIn')).toBeTruthy()
  expect(screen.queryByRole('link')).toBeNull()
})

//GenAI prompt: Add a test to check that the nav bar shows a "Log out" button when a user is logged in.
//GenAI response:
test('a logged-in user sees a Log out button', () => {
  renderNavBar(alex)
  expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
})
//GenAI response ends
//Reflection: works

//GenAI prompt: Add a test to check that the nav bar does not show a "Log out" button when no user is logged in.
//GenAI response:
test('there is no Log out button when no one is logged in', () => {
  renderNavBar(null)
  expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull()
})
//GenAI response ends
//Reflection: works