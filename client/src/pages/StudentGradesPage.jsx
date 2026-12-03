import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { getMyProfile } from '../api/auth.js'
import { getAssignments, getClass, getMySubmissions } from '../api/classes.js'

// Formats a date from the server, e.g. "Nov 7, 2026".
function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// Formats a percentage to at most one decimal place, e.g. "87.5%" or "90%".
function formatPercent(value) {
  return `${Math.round(value * 10) / 10}%`
}

// Returns a score as a percentage of the assignment's points, e.g. 45 of 50 is 90.
function percentOf(submission, assignment) {
  return (submission.score / assignment.points_possible) * 100
}

// Describes the student's grade on one assignment, e.g. "45 / 50 (90%)".
function gradeText(assignment, submission) {
  if (!submission) return 'Not submitted'
  if (submission.score === null) return 'Not graded yet'
  return `${submission.score} / ${assignment.points_possible} (${formatPercent(percentOf(submission, assignment))})`
}

// The teacher's feedback on a graded submission. Ungraded or missing work shows nothing.
function feedbackText(submission) {
  if (submission?.score == null) return ''
  return submission.feedback?.trim() || 'No feedback'
}

// Averages the student's percentages on graded assignments, each assignment counting
// equally (no weightings). Returns null when nothing has been graded yet.
function averagePercent(assignments, submissionsByAssignment) {
  const percents = assignments
    .filter((assignment) => submissionsByAssignment.get(assignment.id)?.score != null)
    .map((assignment) => percentOf(submissionsByAssignment.get(assignment.id), assignment))
  if (percents.length === 0) return null
  return percents.reduce((sum, percent) => sum + percent, 0) / percents.length
}

// Shows every assignment in the class with the student's grade on it.
function GradesTable({ assignments, submissionsByAssignment }) {
  if (assignments.length === 0) {
    return <p>This class has no assignments yet.</p>
  }

  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Assignment</th>
          <th scope="col">Due</th>
          <th scope="col">Grade</th>
          <th scope="col">Feedback</th>
        </tr>
      </thead>
      <tbody>
        {assignments.map((assignment) => (
          <tr key={assignment.id}>
            <td>{assignment.title}</td>
            <td>{assignment.due_date ? formatDate(assignment.due_date) : 'No due date'}</td>
            <td>{gradeText(assignment, submissionsByAssignment.get(assignment.id))}</td>
            <td style={{ whiteSpace: 'pre-wrap' }}>{feedbackText(submissionsByAssignment.get(assignment.id))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Shows a student their grades for every assignment in one class, then their average.
// Open it at /classes/:classId/grades.
function StudentGradesPage() {
  const { classId } = useParams()
  const [student, setStudent] = useState(null)
  const [classInfo, setClassInfo] = useState(null)
  const [assignments, setAssignments] = useState([])
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState(new Map())
  // 'loading' | 'ready' | 'logged-out' | 'error'
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  // Loads the student, the class, its assignments and the student's submissions.
  useEffect(() => {
    let ignore = false // stops state updates if the page closes mid-request

    async function load() {
      try {
        const profile = await getMyProfile()
        if (ignore) return
        if (!profile) {
          setStatus('logged-out')
          return
        }
        if (profile.role !== 'student') {
          setError('This page is for student accounts.')
          setStatus('error')
          return
        }
        const [classData, classAssignments, submissions] = await Promise.all([
          getClass(classId),
          getAssignments(classId),
          getMySubmissions(classId),
        ])
        if (ignore) return
        setStudent(profile)
        setClassInfo(classData.class)
        setAssignments(classAssignments)
        setSubmissionsByAssignment(new Map(submissions.map((submission) => [submission.assignment_id, submission])))
        setStatus('ready')
      } catch (err) {
        if (ignore) return
        // fetch throws a TypeError when the server isn't running.
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      }
    }

    load()
    return () => {
      ignore = true
    }
  }, [classId])

  // TODO: go to the class page once class pages exist.
  function goBackToClass() {}

  const average = averagePercent(assignments, submissionsByAssignment)

  return (
    <main>
      <h1>My Grades</h1>
      <button type="button" onClick={goBackToClass}>Back to class</button>

      {status === 'loading' && <p>Loading your grades...</p>}

      {status === 'logged-out' && <p>You need to log in to see your grades.</p>}

      {status === 'error' && <p>{error}</p>}

      {status === 'ready' && (
        <>
          <p>Class: {classInfo.name}</p>
          <p>Student: {student.display_name || student.username}</p>
          <GradesTable assignments={assignments} submissionsByAssignment={submissionsByAssignment} />
          <p>Average grade: {average === null ? 'No graded assignments yet' : formatPercent(average)}</p>
        </>
      )}
    </main>
  )
}

export default StudentGradesPage
