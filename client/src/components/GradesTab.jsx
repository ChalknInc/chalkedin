import { useEffect, useState } from 'react'
import { getAssignments, getMySubmissions } from '../api/classes.js'
import './GradesTab.css'

function formatDate(value) {
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatPercent(value) {
  return `${Math.round(value * 10) / 10}%`
}

function percentOf(submission, assignment) {
  return (submission.score / assignment.points_possible) * 100
}

function gradeText(assignment, submission) {
  if (!submission) return 'Not submitted'
  if (submission.score === null) return 'Not graded yet'
  return `${submission.score} / ${assignment.points_possible} (${formatPercent(percentOf(submission, assignment))})`
}

function feedbackText(submission) {
  if (submission?.score == null) return ''
  return submission.feedback?.trim() || 'No feedback'
}

function averagePercent(assignments, submissionsByAssignment) {
  const percents = assignments
    .filter((assignment) => submissionsByAssignment.get(assignment.id)?.score != null)
    .map((assignment) => percentOf(submissionsByAssignment.get(assignment.id), assignment))
  if (percents.length === 0) return null
  return percents.reduce((sum, percent) => sum + percent, 0) / percents.length
}

function GradesTab({ classId }) {
  const [assignments, setAssignments] = useState([])
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState(new Map())
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false

    Promise.all([getAssignments(classId), getMySubmissions(classId)])
      .then(([loadedAssignments, submissions]) => {
        if (ignore) return
        setAssignments(loadedAssignments)
        setSubmissionsByAssignment(new Map(submissions.map((submission) => [submission.assignment_id, submission])))
        setStatus('ready')
      })
      .catch((err) => {
        if (ignore) return
        setError(err instanceof TypeError ? 'Could not reach the server' : err.message)
        setStatus('error')
      })

    return () => {
      ignore = true
    }
  }, [classId])

  if (status === 'loading') return <p>Loading grades...</p>
  if (status === 'error') return <p className="grades-tab-error">{error}</p>
  if (assignments.length === 0) return <p>This class has no assignments yet.</p>

  const average = averagePercent(assignments, submissionsByAssignment)

  return (
    <>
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
          {assignments.map((assignment) => {
            const submission = submissionsByAssignment.get(assignment.id)
            return (
              <tr key={assignment.id}>
                <td>{assignment.title}</td>
                <td>{assignment.due_date ? formatDate(assignment.due_date) : 'No due date'}</td>
                <td>{gradeText(assignment, submission)}</td>
                <td className="grades-tab-feedback">{feedbackText(submission)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p>Average grade: {average === null ? 'No graded assignments yet' : formatPercent(average)}</p>
    </>
  )
}

export default GradesTab
