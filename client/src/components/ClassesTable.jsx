import { Link } from 'react-router'
import './ClassesTable.css'

// Formats a date from the server, e.g. "Nov 7, 2026".
function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// Shows a student's classes as a table, like Canvas's "All Courses" page.
// Each class name links to its class page, so this must be rendered inside a router.
function ClassesTable({ classes }) {
  if (classes.length === 0) {
    return <p className="classes-table-empty">You are not enrolled in any classes yet.</p>
  }

  return (
    <table className="classes-table">
      <thead>
        <tr>
          <th scope="col">Course</th>
          <th scope="col">Teacher</th>
          <th scope="col">Enrolled as</th>
          <th scope="col">Joined</th>
        </tr>
      </thead>
      <tbody>
        {classes.map((course) => (
          <tr key={course.id}>
            <td>
              <Link to={`/classes/${course.id}`}>{course.name}</Link>
            </td>
            <td>{course.teacher_display_name || course.teacher_username}</td>
            <td>Student</td>
            <td>{formatDate(course.enrolled_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default ClassesTable