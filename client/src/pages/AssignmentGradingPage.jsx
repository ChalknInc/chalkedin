import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getAssignment, getSubmissions, gradeSubmission } from '../api/assignments.js'
import { getStudents } from '../api/classes.js'
import GradeForm from '../components/GradeForm.jsx'
import './AssignmentGradingPage.css'

// Formats a date and time from the server, e.g. "Dec 15, 2026, 11:59 PM".
function formatDateTime(value) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

// Formats a due date, e.g. "Due Dec 15, 2026, 11:59 PM".
function formatDueDate(value) {
  return value ? `Due ${formatDateTime(value)}` : 'No due date'
}

// Describes where a student is on the assignment:
// - "Graded (9 / 10)": the teacher gave a score
// - "Submitted": turned in, waiting for a grade
// - "Missing": nothing turned in and the due date has passed
// - "Not submitted": nothing turned in yet, and there is still time (or no due date)
function submissionStatus(assignment, submission) {
  if (submission?.graded_at) return `Graded (${submission.score} / ${assignment.points_possible})`
  if (submission) return 'Submitted'
  if (assignment.due_date && new Date(assignment.due_date) < new Date()) return 'Missing'
  return 'Not submitted'
}

// One row per student in the class, with the status of their work on the assignment.
// Students who turned something in get a View button, which calls onView(student).
function StudentsTable({ assignment, students, submissionsByStudent, onView }) {
  if (students.length === 0) {
    return <p className="grading-page-empty">No students in this class yet.</p>
  }

  return (
    <table className="grading-page-table">
      <thead>
        <tr>
          <th scope="col">Student</th>
          <th scope="col">Status</th>
          <th scope="col">Submitted</th>
          <th scope="col">
            <span className="grading-page-hidden-label">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {students.map((student) => {
          const submission = submissionsByStudent.get(student.id)
          return (
            <tr key={student.id}>
              <td>
                <Link to={`/profile/${student.id}`}>{student.username}</Link>
              </td>
              <td>{submissionStatus(assignment, submission)}</td>
              <td>{submission ? formatDateTime(submission.submitted_at) : '-'}</td>
              <td>
                {submission && (
                  <button type="button" onClick={() => onView(student)}>
                    View
                  </button>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// Shows one student's submission: when they turned it in, their text, the grade if there is
// one, and a form to grade it. onGrade({ score, feedback }) saves a grade; onClose() hides it.
function SubmissionPanel({ assignment, student, submission, onGrade, onClose }) {
  return (
    <section className="grading-page-submission" aria-label={`Submission from ${student.username}`}>
      <header className="grading-page-submission-header">
        <h2>{student.display_name ? `${student.display_name} (${student.username})` : student.username}</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </header>
      <p className="grading-page-submission-time">Submitted {formatDateTime(submission.submitted_at)}</p>
      <p className="grading-page-submission-text">{submission.text}</p>
      {submission.graded_at ? (
        <>
          <p>Score: {submission.score} / {assignment.points_possible}</p>
          {submission.feedback && <p>Feedback: {submission.feedback}</p>}
        </>
      ) : (
        <p>Not graded yet</p>
      )}
      <GradeForm assignment={assignment} submission={submission} onSave={onGrade} />
    </section>
  )
}

// Teacher page for grading one assignment, at /classes/:classId/assignments/:assignmentId.
// Shows the assignment's title, points and due date, and every student in the class with
// the status of their work. The roster comes from the class, so students who turned nothing
// in are listed too.
function AssignmentGradingPage() {
  const { classId, assignmentId } = useParams()
  const [assignment, setAssignment] = useState(null)
  const [students, setStudents] = useState([])
  // Each student's submission, keyed by student id.
  const [submissionsByStudent, setSubmissionsByStudent] = useState(new Map())
  // The student whose submission is open, or null when none is.
  const [viewedStudent, setViewedStudent] = useState(null)
  // 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request

    async function load() {
      setStatus('loading')
      try {
        const [loadedAssignment, roster, submissions] = await Promise.all([
          getAssignment(classId, assignmentId),
          getStudents(classId),
          getSubmissions(classId, assignmentId),
        ])
        if (ignore) return
        setAssignment(loadedAssignment)
        setStudents(roster)
        setSubmissionsByStudent(new Map(submissions.map((submission) => [submission.student_id, submission])))
        setStatus('ready')
      } catch (err) {
        if (ignore) return
        setError(err.message)
        setStatus('error')
      }
    }

    load()
    return () => {
      ignore = true
    }
  }, [classId, assignmentId])

  // Saves a grade for a student's submission, then shows it in their row and the open panel.
  // Errors are left for the grade form to show.
  async function handleGrade(studentId, grade) {
    const submission = submissionsByStudent.get(studentId)
    await gradeSubmission(classId, assignmentId, submission.id, grade)
    setSubmissionsByStudent((current) =>
      new Map(current).set(studentId, { ...submission, ...grade, graded_at: new Date().toISOString() }),
    )
  }

  return (
    <div className="grading-page">
      <main className="grading-page-main">
        <Link className="grading-page-back" to={`/classes/${classId}?tab=assignments`}>
          Back to class
        </Link>

        {status === 'loading' && <p>Loading assignment...</p>}
        {status === 'error' && <p className="grading-page-error">{error}</p>}
        {status === 'ready' && (
          <>
            <header className="grading-page-header">
              <h1>{assignment.title}</h1>
              <p className="grading-page-details">
                <span>{assignment.points_possible} points</span>
                <span>{formatDueDate(assignment.due_date)}</span>
              </p>
            </header>
            <StudentsTable
              assignment={assignment}
              students={students}
              submissionsByStudent={submissionsByStudent}
              onView={setViewedStudent}
            />
            {viewedStudent && (
              <SubmissionPanel
                key={viewedStudent.id}
                assignment={assignment}
                student={viewedStudent}
                submission={submissionsByStudent.get(viewedStudent.id)}
                onGrade={(grade) => handleGrade(viewedStudent.id, grade)}
                onClose={() => setViewedStudent(null)}
              />
            )}
          </>
        )}
      </main>
    </div>
  )
}

export default AssignmentGradingPage
