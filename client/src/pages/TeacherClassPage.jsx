import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getClass } from '../api/classes.js'
import './TeacherClassPage.css'

// Page a teacher sees after clicking one of their classes on the dashboard.
// For now it only shows the class name.
function TeacherClassPage() {
  const { classId } = useParams()
  // What the server answered, and for which class, so switching classes shows "Loading..." again.
  const [result, setResult] = useState(null)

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
    content = <h1>{result.course.name}</h1>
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
