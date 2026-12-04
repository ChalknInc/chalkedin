import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { getClass } from '../api/classes.js'
import StudentsTab from '../components/StudentsTab.jsx'
import AssignmentsTab from '../components/AssignmentsTab.jsx'
import StudyGroupsTab from '../components/StudyGroupsTab.jsx'
import AnnouncementsTab from '../components/AnnouncementsTab.jsx'
import FeedbackTab from '../components/FeedbackTab.jsx'
import GradesTab from '../components/GradesTab.jsx'
import './ClassPage.css'

// The tabs on a class page. Students don't see the Students tab, and teachers don't see the Grades tab.
const TABS = [
  { id: 'students', label: 'Students', teacherOnly: true },
  { id: 'assignments', label: 'Assignments' },
  { id: 'grades', label: 'Grades', studentOnly: true },
  { id: 'announcements', label: 'Announcements' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'study-groups', label: 'Study groups' },
]

// One page per class, at /classes/:classId. The open tab is kept in the address
// (?tab=assignments), so a refresh or a shared link opens the same tab.
function ClassPage() {
  const { classId } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const [course, setCourse] = useState(null)
  const [role, setRole] = useState(null) // 'teacher' | 'student'
  // The class that course, role and error belong to. While it doesn't match the address,
  // the page shows "Loading class..." instead of the old class's name and tabs.
  const [loadedClassId, setLoadedClassId] = useState(null)
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  // True when the server answered 401, so the error links to the login page.
  const [loggedOut, setLoggedOut] = useState(false)

  // Loads the class and the user's role in it.
  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request

    async function load() {
      try {
        const data = await getClass(classId)
        if (ignore) return
        setCourse(data.class)
        setRole(data.my_role)
        setLoadedClassId(classId)
        setStatus('ready')
      } catch (err) {
        if (ignore) return
        // fetch throws a TypeError when the server isn't running.
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setLoggedOut(err.status === 401)
        setLoadedClassId(classId)
        setStatus('error')
      }
    }

    load()
    return () => {
      ignore = true
    }
  }, [classId])

  if (status === 'loading' || loadedClassId !== classId) {
    return <p className="class-page-message">Loading class...</p>
  }

  if (status === 'error') {
    return (
      <div className="class-page-message">
        <p className="class-page-error">{error}</p>
        {loggedOut ? <Link to="/login">Log in</Link> : <Link to="/dashboard">Back to dashboard</Link>}
      </div>
    )
  }

  const isTeacher = role === 'teacher'
  const tabs = TABS.filter((tab) => (isTeacher ? !tab.studentOnly : !tab.teacherOnly))
  const requestedTab = searchParams.get('tab')
  const activeTab = tabs.some((tab) => tab.id === requestedTab) ? requestedTab : tabs[0].id

  return (
    <div className="class-page">
      <main className="class-page-main">
        <h1>{course.name}</h1>
        <p className="class-page-teacher">
          Taught by{' '}
          <Link to={`/profile/${course.teacher_id}`}>{course.teacher_display_name || course.teacher_username}</Link>
        </p>

        <nav className="class-page-tabs" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={tab.id === activeTab}
              className={tab.id === activeTab ? 'class-page-tab class-page-tab-active' : 'class-page-tab'}
              onClick={() => setSearchParams({ tab: tab.id })}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <section className="class-page-panel" role="tabpanel">
          {activeTab === 'students' && <StudentsTab classId={classId} />}
          {activeTab === 'assignments' && <AssignmentsTab classId={classId} isTeacher={isTeacher} />}
          {activeTab === 'grades' && <GradesTab classId={classId} />}
          {activeTab === 'study-groups' && <StudyGroupsTab classId={classId} isTeacher={isTeacher} />}
          {activeTab === 'announcements' && <AnnouncementsTab classId={classId} isTeacher={isTeacher} />}
          {activeTab === 'feedback' && <FeedbackTab classId={classId} isTeacher={isTeacher} />}
        </section>
      </main>
    </div>
  )
}

export default ClassPage
