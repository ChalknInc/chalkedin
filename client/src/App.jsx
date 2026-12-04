import { useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import LoginPage from './pages/LoginPage.jsx'
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import SignupPage from './pages/SignupPage.jsx'
import StudentDashboard from './pages/StudentDashboard.jsx'
import StudentGradesPage from './pages/StudentGradesPage.jsx'
import TeacherDashboard from './pages/TeacherDashboard.jsx'
import ClassPage from './pages/ClassPage.jsx'
import AssignmentGradingPage from './pages/AssignmentGradingPage.jsx'
import AppLayout from './components/AppLayout.jsx'

const endpoints = [
  { name: 'Health', method: 'GET', path: '/api/health' },
  { name: 'Sign up', method: 'POST', path: '/api/auth/register', body: ['username', 'password', 'role', 'security_answer'] },
  { name: 'Log in', method: 'POST', path: '/api/auth/login', body: ['username', 'password'] },
  { name: 'Current user', method: 'GET', path: '/api/auth/me' },
  { name: 'Log out', method: 'POST', path: '/api/auth/logout' },
  { name: 'Get security question', method: 'GET', path: '/api/auth/security-question' },
  { name: 'Reset password', method: 'POST', path: '/api/auth/reset-password', body: ['username', 'security_answer', 'new_password'] },
  { name: 'Activate teacher', method: 'POST', path: '/api/teachers/activate', body: ['key'] },
  { name: 'Create teacher code', method: 'POST', path: '/api/teachers/codes' },
  { name: 'Get profile', method: 'GET', path: '/api/auth/profile' },
  {
    name: 'Update profile',
    method: 'PUT',
    path: '/api/auth/profile',
    body: ['display_name', 'bio', 'pronouns', 'grade', 'school'],
  },
  { name: 'Get user profile', method: 'GET', path: '/api/auth/profile/:userId' },
  { name: 'Create class', method: 'POST', path: '/api/classes', body: ['name'] },
  { name: 'Get taught classes', method: 'GET', path: '/api/classes' },
  { name: 'Get enrolled classes', method: 'GET', path: '/api/classes/enrolled' },
  { name: 'Get to-do list', method: 'GET', path: '/api/classes/todo' },
  { name: 'Join class', method: 'POST', path: '/api/classes/join', body: ['join_code'] },
  { name: 'Get class', method: 'GET', path: '/api/classes/:classId' },
  { name: 'Rename class', method: 'PUT', path: '/api/classes/:classId', body: ['name'] },
  { name: 'Delete class', method: 'DELETE', path: '/api/classes/:classId' },
  { name: 'Leave class', method: 'DELETE', path: '/api/classes/:classId/enrollment' },
  { name: 'Add student', method: 'POST', path: '/api/classes/:classId/students', body: ['username'] },
  { name: 'Get students', method: 'GET', path: '/api/classes/:classId/students' },
  { name: 'Search students', method: 'GET', path: '/api/classes/:classId/students/search', query: ['q'] },
  { name: 'Remove student', method: 'DELETE', path: '/api/classes/:classId/students/:studentId' },
  { name: 'Search class', method: 'GET', path: '/api/classes/:classId/search', query: ['q'] },
  {
    name: 'Create assignment',
    method: 'POST',
    path: '/api/classes/:classId/assignments',
    body: ['title', 'description', 'due_date', 'points_possible'],
  },
  { name: 'Get assignments', method: 'GET', path: '/api/classes/:classId/assignments' },
  { name: 'Get assignment', method: 'GET', path: '/api/classes/:classId/assignments/:assignmentId' },
  {
    name: 'Update assignment',
    method: 'PUT',
    path: '/api/classes/:classId/assignments/:assignmentId',
    body: ['title', 'description', 'due_date', 'points_possible'],
  },
  { name: 'Delete assignment', method: 'DELETE', path: '/api/classes/:classId/assignments/:assignmentId' },
  { name: 'Post announcement', method: 'POST', path: '/api/classes/:classId/announcements', body: ['title', 'body'] },
  { name: 'Get announcements', method: 'GET', path: '/api/classes/:classId/announcements' },
  {
    name: 'Update announcement',
    method: 'PUT',
    path: '/api/classes/:classId/announcements/:announcementId',
    body: ['title', 'body'],
  },
  { name: 'Delete announcement', method: 'DELETE', path: '/api/classes/:classId/announcements/:announcementId' },
  { name: 'Submit assignment', method: 'PUT', path: '/api/classes/:classId/assignments/:assignmentId/submission', body: ['text'] },
  { name: 'Get my submissions', method: 'GET', path: '/api/classes/:classId/my-submissions' },
  { name: 'Get submissions', method: 'GET', path: '/api/classes/:classId/assignments/:assignmentId/submissions' },
  {
    name: 'Grade submission',
    method: 'PUT',
    path: '/api/classes/:classId/assignments/:assignmentId/submissions/:submissionId/grade',
    body: ['score', 'feedback'],
  },
  { name: 'Get gradebook', method: 'GET', path: '/api/classes/:classId/gradebook' },
  { name: 'Post feedback', method: 'POST', path: '/api/classes/:classId/feedback', body: ['body', 'anonymous'] },
  { name: 'Get feedback', method: 'GET', path: '/api/classes/:classId/feedback', query: ['sort'] },
  { name: 'Delete feedback', method: 'DELETE', path: '/api/classes/:classId/feedback/:postId' },
  { name: 'Vote on feedback', method: 'PUT', path: '/api/classes/:classId/feedback/:postId/vote', body: ['value'] },
  {
    name: 'Comment on feedback',
    method: 'POST',
    path: '/api/classes/:classId/feedback/:postId/comments',
    body: ['body', 'anonymous'],
  },
  { name: 'Get feedback comments', method: 'GET', path: '/api/classes/:classId/feedback/:postId/comments' },
  {
    name: 'Delete feedback comment',
    method: 'DELETE',
    path: '/api/classes/:classId/feedback/:postId/comments/:commentId',
  },
  {
    name: 'Create study group',
    method: 'POST',
    path: '/api/classes/:classId/study-groups',
    body: ['name', 'description', 'max_members'],
  },
  { name: 'Get study groups', method: 'GET', path: '/api/classes/:classId/study-groups' },
  { name: 'Get study group', method: 'GET', path: '/api/classes/:classId/study-groups/:groupId' },
  { name: 'Delete study group', method: 'DELETE', path: '/api/classes/:classId/study-groups/:groupId' },
  { name: 'Join study group', method: 'POST', path: '/api/classes/:classId/study-groups/:groupId/join' },
  { name: 'Leave study group', method: 'POST', path: '/api/classes/:classId/study-groups/:groupId/leave' },
  {
    name: 'Assign student to study group',
    method: 'POST',
    path: '/api/classes/:classId/study-groups/:groupId/members',
    body: ['username'],
  },
  {
    name: 'Remove student from study group',
    method: 'DELETE',
    path: '/api/classes/:classId/study-groups/:groupId/members/:userId',
  },
]

const NUMBER_FIELDS = ['score', 'points_possible', 'value', 'max_members']
// Typing "true" or "false" into these fields sends a real true or false.
const BOOLEAN_FIELDS = ['anonymous']

// Returns the names of the :params in a path.
function getPathParams(path) {
  return [...path.matchAll(/:(\w+)/g)].map((match) => match[1])
}

// Builds the request URL from the values typed into the form.
function buildUrl(endpoint, values) {
  const path = endpoint.path.replace(/:(\w+)/g, (_, param) => encodeURIComponent(values[param] ?? ''))
  const query = new URLSearchParams((endpoint.query ?? []).map((field) => [field, values[field] ?? '']))
  return endpoint.query ? `${path}?${query}` : path
}

// Builds the JSON request body, leaving out empty fields.
function buildBody(endpoint, values) {
  const body = {}
  for (const field of endpoint.body ?? []) {
    const value = values[field]
    if (!value) continue
    if (NUMBER_FIELDS.includes(field)) {
      body[field] = Number(value)
    } else if (BOOLEAN_FIELDS.includes(field) && (value === 'true' || value === 'false')) {
      body[field] = value === 'true'
    } else {
      body[field] = value
    }
  }
  return body
}

// Sends the request and returns the status and response as text.
async function callEndpoint(endpoint, values) {
  try {
    const res = await fetch(buildUrl(endpoint, values), {
      method: endpoint.method,
      headers: endpoint.body ? { 'Content-Type': 'application/json' } : undefined,
      body: endpoint.body ? JSON.stringify(buildBody(endpoint, values)) : undefined,
    })
    return `${res.status}\n${await res.text()}`
  } catch {
    return 'Could not reach the server'
  }
}

// Shows one endpoint: its input fields, a button to call it, and the response.
function EndpointTester({ endpoint }) {
  const [values, setValues] = useState({})
  const [response, setResponse] = useState('')
  const fields = [...getPathParams(endpoint.path), ...(endpoint.query ?? []), ...(endpoint.body ?? [])]

  return (
    <fieldset>
      <legend>{endpoint.name}</legend>
      <p>{endpoint.method} {endpoint.path}</p>
      {fields.map((field) => (
        <input
          key={field}
          placeholder={field}
          value={values[field] ?? ''}
          onChange={(event) => setValues({ ...values, [field]: event.target.value })}
        />
      ))}
      <button onClick={async () => setResponse(await callEndpoint(endpoint, values))}>{endpoint.name}</button>
      <pre>{response}</pre>
    </fieldset>
  )
}

// Lists a tester for every backend endpoint. Open it at /api-tester.
function ApiTester() {
  return (
    <main>
      <h1>ChalkedIn API tester</h1>
      <p><a href="#dashboard">Open the student dashboard</a></p>
      <p><a href="/teacher-dashboard">Open the teacher dashboard</a></p>
      {endpoints.map((endpoint) => (
        <EndpointTester key={endpoint.name} endpoint={endpoint} />
      ))}
    </main>
  )
}


// Placeholder until the real home page is built. Greets the user that the
// login or sign-up page passed along. That user is gone after a page refresh,
// so it falls back to a plain "Welcome".
function HomePlaceholder() {
  const { state } = useLocation()
  const username = state?.user?.username
  return <h1>{username ? `Welcome, ${username}` : "Welcome"}</h1>
}

// Shows the page that matches the address bar. Any other address goes to /login.
function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/api-tester" element={<ApiTester />} />
      <Route element={<AppLayout />}>
        <Route path="/home" element={<HomePlaceholder />} />
        <Route path="/dashboard" element={<StudentDashboard />} />
        <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
        <Route path="/classes/:classId/grades" element={<StudentGradesPage />} />
        <Route path="/classes/:classId" element={<ClassPage />} />
        <Route path="/classes/:classId/assignments/:assignmentId" element={<AssignmentGradingPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/:userId" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}


export default App
