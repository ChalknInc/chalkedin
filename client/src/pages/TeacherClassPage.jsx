import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getClass } from '../api/classes.js'
import CreateAssignmentModal from '../components/CreateAssignmentModal.jsx'
import './TeacherClassPage.css'

// Page a teacher sees after clicking one of their classes on the dashboard.
// Shows the class name and a button that opens the create-assignment pop-up.
function TeacherClassPage() {
  const { classId } = useParams()
  // What the server answered, and for which class, so switching classes shows "Loading..." again.
  const [result, setResult] = useState(null)
  const [showCreateAssignment, setShowCreateAssignment] = useState(false)

  // The form makes no backend call yet, so submitting just closes the pop-up.
  function handleAssignmentSubmitted() {
    setShowCreateAssignment(false)
  }

  useEffect(() => {
    let cancelled = false

    getClass(classId)
      .then((data) => {
        if (!cancelled) setResult({ classId, course: data.class, myRole: data.my_role })
      })
      .catch((err) => {
        if (!cancelled) setResult({ classId, error: err.message })
      })

    return () => {
      cancelled = true
    }
  }, [classId])

  let content
  if (result?.classId !== classId) {
    content = <p className="teacher-class-loading">Loading...</p>
  } else if (result.error) {
    content = <p className="teacher-class-error">{result.error}</p>
  } else if (result.myRole !== 'teacher') {
    content = <p className="teacher-class-error">Only the teacher of this class can see this page.</p>
  } else {
    content = (
      <>
        <h1>{result.course.name}</h1>

        <section className="teacher-class-section">
          <div className="teacher-class-section-header">
            <h2>Assignments</h2>
            <button
              type="button"
              className="teacher-class-button"
              onClick={() => setShowCreateAssignment(true)}
            >
              Create assignment
            </button>
          </div>
        </section>

        {showCreateAssignment && (
          <CreateAssignmentModal
            onClose={() => setShowCreateAssignment(false)}
            onSubmit={handleAssignmentSubmitted}
          />
        )}
      </>
    )
  }

  return (
    <div className="teacher-class">
      <header className="teacher-class-header">
        <Link to="/teacher-dashboard">&larr; Back to dashboard</Link>
      </header>
      <main className="teacher-class-main">{content}</main>
    </div>
  )
}

export default TeacherClassPage
