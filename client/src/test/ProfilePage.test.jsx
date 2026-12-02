// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import ProfilePage from '../pages/ProfilePage.jsx'

// Alex Kim's full profile, as the server sends it. Grade is filled in so the
// tests can check that the page never shows it.
const alexProfile = {
  id: 2,
  username: 'alex_kim',
  role: 'student',
  display_name: 'Alex Kim',
  bio: 'I like biology and drawing.',
  pronouns: 'they/them',
  grade: '11th',
  school: 'Westwood High',
  created_at: '2026-09-01T12:00:00.000Z',
}

// Ms. Rivera teaches one of Alex's classes. She has left her pronouns and bio empty.
const riveraProfile = {
  id: 7,
  username: 'ms_rivera',
  role: 'teacher',
  display_name: 'Ms. Rivera',
  bio: null,
  pronouns: null,
  grade: '12th',
  school: 'Westwood High',
  created_at: '2026-08-15T12:00:00.000Z',
}

// Replaces fetch with a fake server that answers GET `path` with `body` and
// `status`, and 404s every other address.
function startFakeServerAt(path, body, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (url !== path) {
      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
    }
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  }))
}

// Fake server for the logged-in user's own profile.
function startFakeServer(body, status = 200) {
  startFakeServerAt('/api/auth/profile', body, status)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function openProfileAt(path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/:userId" element={<ProfilePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function openMyProfile() {
  openProfileAt('/profile')
}

test('shows loading while the profile is being fetched', () => {
  startFakeServer({ profile: alexProfile })
  openMyProfile()

  expect(screen.getByText('Loading...')).toBeTruthy()
})

test('shows the logged-in user\'s basic information', async () => {
  startFakeServer({ profile: alexProfile })
  openMyProfile()

  expect(await screen.findByRole('heading', { name: 'Alex Kim' })).toBeTruthy()
  expect(screen.getByText('@alex_kim')).toBeTruthy()
  expect(screen.getByText('Student')).toBeTruthy()
  expect(screen.getByText('they/them')).toBeTruthy()
  expect(screen.getByText('Westwood High')).toBeTruthy()
  expect(screen.getByText('I like biology and drawing.')).toBeTruthy()
  expect(screen.getByText('Joined Sep 1, 2026')).toBeTruthy()
})

test('never shows grade, even when the server sends one', async () => {
  startFakeServer({ profile: alexProfile })
  openMyProfile()

  await screen.findByRole('heading', { name: 'Alex Kim' })
  expect(screen.queryByText('11th')).toBeNull()
  expect(screen.queryByText(/grade/i)).toBeNull()
})

test('uses the username as the heading when there is no display name', async () => {
  startFakeServer({ profile: { ...alexProfile, display_name: null } })
  openMyProfile()

  expect(await screen.findByRole('heading', { name: 'alex_kim' })).toBeTruthy()
})

test('shows "Not added yet" for each empty field on your own profile', async () => {
  startFakeServer({ profile: { ...alexProfile, bio: null, pronouns: null, school: null } })
  openMyProfile()

  await screen.findByRole('heading', { name: 'Alex Kim' })
  expect(screen.getAllByText('Not added yet')).toHaveLength(3)
})

test('asks a logged-out user to log in', async () => {
  startFakeServer({ error: 'Not logged in' }, 401)
  openMyProfile()

  expect(await screen.findByText('Please log in to see your profile.')).toBeTruthy()
})

test('shows an error when the profile cannot be loaded', async () => {
  startFakeServer({ error: 'Could not get profile' }, 500)
  openMyProfile()

  expect(await screen.findByText(/Could not get your profile/)).toBeTruthy()
})

// Viewing another user's profile at /profile/:userId

test('shows another user\'s basic information', async () => {
  startFakeServerAt('/api/auth/profile/7', { profile: riveraProfile })
  openProfileAt('/profile/7')

  expect(await screen.findByRole('heading', { name: 'Ms. Rivera' })).toBeTruthy()
  expect(screen.getByText('@ms_rivera')).toBeTruthy()
  expect(screen.getByText('Teacher')).toBeTruthy()
  expect(screen.getByText('Westwood High')).toBeTruthy()
  expect(screen.getByText('Joined Aug 15, 2026')).toBeTruthy()
})

test('hides empty fields on another user\'s profile instead of saying "Not added yet"', async () => {
  startFakeServerAt('/api/auth/profile/7', { profile: riveraProfile })
  openProfileAt('/profile/7')

  await screen.findByRole('heading', { name: 'Ms. Rivera' })
  expect(screen.queryByText('Not added yet')).toBeNull()
  expect(screen.queryByText('Pronouns')).toBeNull()
  expect(screen.queryByText('Bio')).toBeNull()
  expect(screen.getByText('School')).toBeTruthy()
})

test('never shows grade on another user\'s profile', async () => {
  startFakeServerAt('/api/auth/profile/7', { profile: riveraProfile })
  openProfileAt('/profile/7')

  await screen.findByRole('heading', { name: 'Ms. Rivera' })
  expect(screen.queryByText('12th')).toBeNull()
  expect(screen.queryByText(/grade/i)).toBeNull()
})

test('says the profile was not found when the server returns 404', async () => {
  startFakeServerAt('/api/auth/profile/99', { error: 'Profile not found' }, 404)
  openProfileAt('/profile/99')

  expect(await screen.findByText(/Profile not found/)).toBeTruthy()
  expect(screen.queryByRole('heading')).toBeNull()
})
