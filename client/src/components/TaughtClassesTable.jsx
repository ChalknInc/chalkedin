import { Link } from 'react-router'
import './ClassesTable.css'

// Formats a date from the server, e.g. "Nov 7, 2026".
function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// Shows the classes a teacher teaches, with the join code students use to join.
// Each class name links to that class's teacher page.
function TaughtClassesTable({ classes }) {
  if (classes.length === 0) {
    return <p className="classes-table-empty">You haven't created any classes yet.</p>
  }

  return (
    <table className="classes-table">
      <thead>
        <tr>
          <th scope="col">Course</th>
          <th scope="col">Join code</th>
          <th scope="col">Created</th>
        </tr>
      </thead>
      <tbody>
        {classes.map((course) => (
          <tr key={course.id}>
            <td>
              <Link to={`/teacher/classes/${course.id}`}>{course.name}</Link>
            </td>
            <td>{course.join_code}</td>
            <td>{formatDate(course.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default TaughtClassesTable
