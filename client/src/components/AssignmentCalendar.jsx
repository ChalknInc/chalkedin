// A month calendar of the student's assignments, each on the day it's due.
function AssignmentCalendar({ assignments, today }) {
  const year = today.getFullYear()
  const month = today.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const days = Array.from({ length: daysInMonth }, (_, index) => new Date(year, month, index + 1))

  return (
    <section>
      <h3>{today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
      <ol>
        {days.map((day) => (
          <li
            key={day.getDate()}
            aria-label={day.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            aria-current={day.getDate() === today.getDate() ? 'date' : undefined}
          >
            {day.getDate()}
            {assignments
              .filter((assignment) => new Date(assignment.due_date).toDateString() === day.toDateString())
              .map((assignment) => (
                <div key={assignment.id}>
                  <span>{assignment.title}</span>
                  <span>{assignment.class_name}</span>
                </div>
              ))}
          </li>
        ))}
      </ol>
    </section>
  )
}

export default AssignmentCalendar
