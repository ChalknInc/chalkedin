// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
        <Route path="/dashboard" element={<h1>Student dashboard</h1>} />
        <Route path="/teacher-dashboard" element={<h1>Teacher dashboard</h1>} />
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

// Editing your own profile

// A fake server that behaves like the real one for profiles: Alex (id 2) is logged in,
// saves change what later requests return, and every PUT body is recorded in `saves`.
// Pass `saveError` to make every save fail with a 400 and that message.
// Pass `failReloads: true` to make GET /api/auth/profile fail with a 500 after the first time.
// Pass `loggedInAs: 7` to be logged in as Ms. Rivera (a teacher) instead of Alex.
function startProfileServer({ saveError, failReloads = false, loggedInAs = 2 } = {}) {
  const profiles = { 2: { ...alexProfile }, 7: { ...riveraProfile } }
  const me = profiles[loggedInAs]
  const saves = []
  let profileLoads = 0

  function reply(body, status = 200) {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }

  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET'

    if (url === '/api/auth/me') {
      return reply({ user: { id: me.id, username: me.username, role: me.role } })
    }
    if (url === '/api/auth/profile' && method === 'GET') {
      profileLoads += 1
      if (failReloads && profileLoads > 1) return reply({ error: 'Could not get profile' }, 500)
      return reply({ profile: me })
    }
    if (url === '/api/auth/profile' && method === 'PUT') {
      const body = JSON.parse(options.body)
      saves.push(body)
      if (saveError) return reply({ error: saveError }, 400)
      // Like the server: trims each value and stores "" as empty.
      for (const [field, value] of Object.entries(body)) {
        me[field] = value?.trim() || null
      }
      return reply({ updated: true })
    }
    const match = url.match(/^\/api\/auth\/profile\/(\d+)$/)
    if (match && profiles[match[1]]) {
      return reply({ profile: profiles[match[1]] })
    }
    return reply({ error: 'Profile not found' }, 404)
  }))

  return { saves }
}

// Opens your own profile and clicks "Edit profile".
async function openEditForm(user) {
  openMyProfile()
  await user.click(await screen.findByRole('button', { name: 'Edit profile' }))
}

test('shows an Edit profile button on your own profile', async () => {
  startProfileServer()
  openMyProfile()

  expect(await screen.findByRole('button', { name: 'Edit profile' })).toBeTruthy()
})

test('does not show an Edit profile button on another user\'s profile', async () => {
  startProfileServer()
  openProfileAt('/profile/7')

  await screen.findByRole('heading', { name: 'Ms. Rivera' })
  expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull()
})

test('the edit form is filled in with your current information and has no grade field', async () => {
  const user = userEvent.setup()
  startProfileServer()
  await openEditForm(user)

  expect(screen.getByLabelText('Display name').value).toBe('Alex Kim')
  expect(screen.getByLabelText('Pronouns').value).toBe('they/them')
  expect(screen.getByLabelText('School').value).toBe('Westwood High')
  expect(screen.getByLabelText('Bio').value).toBe('I like biology and drawing.')
  expect(screen.queryByLabelText(/grade/i)).toBeNull()
})

test('saving sends only the changed fields, closes the form and shows the new information', async () => {
  const user = userEvent.setup()
  const { saves } = startProfileServer()
  await openEditForm(user)

  await user.clear(screen.getByLabelText('Bio'))
  await user.type(screen.getByLabelText('Bio'), 'Now I like chemistry.')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('Now I like chemistry.')).toBeTruthy()
  expect(saves).toEqual([{ bio: 'Now I like chemistry.' }])
  expect(screen.queryByLabelText('Bio')).toBeNull()
  expect(screen.getByText('they/them')).toBeTruthy()
})

test('clearing a field saves it as empty and shows "Not added yet"', async () => {
  const user = userEvent.setup()
  const { saves } = startProfileServer()
  await openEditForm(user)

  await user.clear(screen.getByLabelText('School'))
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('Not added yet')).toBeTruthy()
  expect(saves).toEqual([{ school: '' }])
  expect(screen.queryByText('Westwood High')).toBeNull()
})

test('cancel closes the form without saving anything', async () => {
  const user = userEvent.setup()
  const { saves } = startProfileServer()
  await openEditForm(user)

  await user.type(screen.getByLabelText('Pronouns'), ' and he/him')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))

  expect(screen.queryByLabelText('Pronouns')).toBeNull()
  expect(screen.getByText('they/them')).toBeTruthy()
  expect(saves).toEqual([])
})

test('a rejected save shows the server error and keeps the form open with your changes', async () => {
  const user = userEvent.setup()
  startProfileServer({ saveError: 'school must be at most 100 characters' })
  await openEditForm(user)

  await user.clear(screen.getByLabelText('School'))
  await user.type(screen.getByLabelText('School'), 'Riverside Academy')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('school must be at most 100 characters')).toBeTruthy()
  expect(screen.getByLabelText('School').value).toBe('Riverside Academy')
})

test('the inputs use the same length limits as the server', async () => {
  const user = userEvent.setup()
  startProfileServer()
  await openEditForm(user)

  expect(screen.getByLabelText('Display name').maxLength).toBe(100)
  expect(screen.getByLabelText('Pronouns').maxLength).toBe(30)
  expect(screen.getByLabelText('School').maxLength).toBe(100)
  expect(screen.getByLabelText('Bio').maxLength).toBe(1000)
})

test('Save is disabled until something is changed', async () => {
  const user = userEvent.setup()
  startProfileServer()
  await openEditForm(user)

  expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(true)
  await user.type(screen.getByLabelText('Display name'), '!')
  expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(false)
})

test('opening your own id at /profile/:userId is treated as your own profile', async () => {
  startProfileServer()
  openProfileAt('/profile/2')

  expect(await screen.findByRole('button', { name: 'Edit profile' })).toBeTruthy()
})

test('when the save works but reloading the profile fails, the form still closes and shows what was saved', async () => {
  const user = userEvent.setup()
  const { saves } = startProfileServer({ failReloads: true })
  await openEditForm(user)

  await user.clear(screen.getByLabelText('Pronouns'))
  await user.type(screen.getByLabelText('Pronouns'), '  she/her  ')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByText('she/her')).toBeTruthy()
  expect(saves).toEqual([{ pronouns: '  she/her  ' }])
  expect(screen.queryByLabelText('Pronouns')).toBeNull()
  expect(screen.getByRole('button', { name: 'Edit profile' })).toBeTruthy()
})

// Setting up your profile right after signing up, at /profile?setup=1

test('profile setup shows a welcome message and opens the edit form straight away', async () => {
  startProfileServer()
  openProfileAt('/profile?setup=1')

  expect(await screen.findByText('Welcome! Tell us a bit about yourself.')).toBeTruthy()
  expect(screen.getByLabelText('Display name').value).toBe('Alex Kim')
})

test('in profile setup, "Skip for now" replaces Cancel and takes a student to their dashboard without saving', async () => {
  const user = userEvent.setup()
  const { saves } = startProfileServer()
  openProfileAt('/profile?setup=1')

  await screen.findByText('Welcome! Tell us a bit about yourself.')
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Skip for now' }))

  expect(await screen.findByRole('heading', { name: 'Student dashboard' })).toBeTruthy()
  expect(saves).toEqual([])
})

test('in profile setup, "Skip for now" takes a teacher to the teacher dashboard', async () => {
  const user = userEvent.setup()
  startProfileServer({ loggedInAs: 7 })
  openProfileAt('/profile?setup=1')

  await user.click(await screen.findByRole('button', { name: 'Skip for now' }))

  expect(await screen.findByRole('heading', { name: 'Teacher dashboard' })).toBeTruthy()
})

test('in profile setup, saving sends the changes and then goes to the dashboard', async () => {
  const user = userEvent.setup()
  const { saves } = startProfileServer()
  openProfileAt('/profile?setup=1')

  await user.clear(await screen.findByLabelText('School'))
  await user.type(screen.getByLabelText('School'), 'Riverside Academy')
  await user.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('heading', { name: 'Student dashboard' })).toBeTruthy()
  expect(saves).toEqual([{ school: 'Riverside Academy' }])
})

test('without ?setup=1 there is no welcome message', async () => {
  startProfileServer()
  openMyProfile()

  await screen.findByRole('heading', { name: 'Alex Kim' })
  expect(screen.queryByText('Welcome! Tell us a bit about yourself.')).toBeNull()
})

// Getting back to your dashboard from a profile

test('your own profile links back to the student dashboard', async () => {
  startProfileServer()
  openMyProfile()

  const link = await screen.findByRole('link', { name: 'Back to dashboard' })
  expect(link.getAttribute('href')).toBe('/dashboard')
})

test('a teacher\'s own profile links back to the teacher dashboard', async () => {
  startProfileServer({ loggedInAs: 7 })
  openMyProfile()

  const link = await screen.findByRole('link', { name: 'Back to dashboard' })
  expect(link.getAttribute('href')).toBe('/teacher-dashboard')
})

test('on another user\'s profile, the link goes to your dashboard, not theirs', async () => {
  startProfileServer()
  openProfileAt('/profile/7')

  await screen.findByRole('heading', { name: 'Ms. Rivera' })
  const link = screen.getByRole('link', { name: 'Back to dashboard' })
  expect(link.getAttribute('href')).toBe('/dashboard')
})

test('profile setup has no back link, since "Skip for now" does that job', async () => {
  startProfileServer()
  openProfileAt('/profile?setup=1')

  await screen.findByText('Welcome! Tell us a bit about yourself.')
  expect(screen.queryByRole('link', { name: 'Back to dashboard' })).toBeNull()
})
