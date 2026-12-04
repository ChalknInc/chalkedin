import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import './AssignmentCalendar.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// The label shown on an assignment for each status. Assignments still to do ('to_do') get none.
const STATUS_LABELS = { missing: 'Missing', submitted: 'Submitted', graded: 'Graded' }

// A key for one calendar day in local time, e.g. "2026-11-15" for December 15 (months start at 0).
function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

// Groups assignments by the local day they're due, keyed by dayKey. Skips ones with no due date.
function groupByDueDay(assignments) {
  const byDay = new Map()
  for (const assignment of assignments) {
    if (!assignment.due_date) continue
    const key = dayKey(new Date(assignment.due_date))
    if (!byDay.has(key)) byDay.set(key, [])
    byDay.get(key).push(assignment)
  }
  return byDay
}

// One assignment: its title, class and status, linking to the class's Assignments tab.
function CalendarItem({ assignment }) {
  const statusLabel = STATUS_LABELS[assignment.status]
  return (
    <Link
      className={`assignment-calendar-item assignment-calendar-item-${assignment.status}`}
      to={`/classes/${assignment.class_id}?tab=assignments`}
    >
      <span className="assignment-calendar-item-title">{assignment.title}</span>
      <span className="assignment-calendar-item-class">{assignment.class_name}</span>
      {statusLabel && <span className="assignment-calendar-item-status">{statusLabel}</span>}
    </Link>
  )
}

// A month calendar of the student's assignments across all their classes, each on the day
// it's due in the student's own time zone. Opens on the month of `today` (a Date; tests pass
// a fixed one, otherwise the clock is used and re-read each midnight so the today mark
// moves if the page stays open overnight).
// `assignments` is the list GET /api/classes/todo returns.
function AssignmentCalendar({ assignments, today: todayProp }) {
  const [clockToday, setClockToday] = useState(() => new Date())
  const today = todayProp ?? clockToday

  // [GenAI Use] Prompt: "Today in the calendar only gets read once, so it goes stale if the page stays open past midnight. How can I update it at midnight?"
  // [GenAI Use] LLM Response Start
  // Re-reads the clock just after the next local midnight.
  useEffect(() => {
    if (todayProp) return
    const nextMidnight = new Date(clockToday.getFullYear(), clockToday.getMonth(), clockToday.getDate() + 1)
    const timer = setTimeout(() => setClockToday(new Date()), nextMidnight - Date.now())
    return () => clearTimeout(timer)
  }, [todayProp, clockToday])
  // [GenAI Use] LLM Response End
  // [GenAI Use] Reflection: Works. I checked the today mark moves at midnight with a fake clock test.

  // The first day of the month on screen. Starts on today's month.
  const [shown, setShown] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))

  const year = shown.getFullYear()
  const monthIndex = shown.getMonth()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const days = Array.from({ length: daysInMonth }, (_, index) => new Date(year, monthIndex, index + 1))
  // How many blank cells go before the 1st, so it lands under its weekday.
  const leadingBlanks = days[0].getDay()
  const todayKey = dayKey(today)
  const dueByDay = groupByDueDay(assignments)
  const nothingDue = days.every((day) => !dueByDay.has(dayKey(day)))
  const noDueDate = assignments.filter((assignment) => !assignment.due_date)

  // Moves the calendar `offset` months forward (or back, when negative).
  function showMonth(offset) {
    setShown(new Date(year, monthIndex + offset, 1))
  }

  return (
    <section className="assignment-calendar" aria-label="Assignment calendar">
      <div className="assignment-calendar-header">
        <button type="button" aria-label="Previous month" onClick={() => showMonth(-1)}>
          &larr;
        </button>
        <h3>{shown.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
        <button type="button" aria-label="Next month" onClick={() => showMonth(1)}>
          &rarr;
        </button>
      </div>

      <div className="assignment-calendar-weekdays" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <ol className="assignment-calendar-grid">
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <li key={`blank-${index}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const key = dayKey(day)
          const isToday = key === todayKey
          return (
            <li
              key={key}
              className={isToday ? 'assignment-calendar-day assignment-calendar-today' : 'assignment-calendar-day'}
              aria-label={day.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
              aria-current={isToday ? 'date' : undefined}
            >
              <span className="assignment-calendar-date">{day.getDate()}</span>
              {(dueByDay.get(key) ?? []).map((assignment) => (
                <CalendarItem key={assignment.id} assignment={assignment} />
              ))}
            </li>
          )
        })}
      </ol>

      {nothingDue && <p className="assignment-calendar-empty">Nothing due this month.</p>}

      {noDueDate.length > 0 && (
        <section className="assignment-calendar-no-date" aria-labelledby="assignment-calendar-no-date-heading">
          <h4 id="assignment-calendar-no-date-heading">No due date</h4>
          {noDueDate.map((assignment) => (
            <CalendarItem key={assignment.id} assignment={assignment} />
          ))}
        </section>
      )}
    </section>
  )
}

export default AssignmentCalendar
