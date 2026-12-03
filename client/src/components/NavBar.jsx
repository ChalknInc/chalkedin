import { NavLink } from 'react-router'
import './NavBar.css'

// The dashboard for a role: teachers have their own, everyone else uses the student one.
function dashboardPath(role) {
  return role === 'teacher' ? '/teacher-dashboard' : '/dashboard'
}

// The bar across the top of every logged-in page.
// `user` is the logged-in user ({ username, role }), null if no one is logged in,
// or undefined while that is still loading (then only the name shows).
function NavBar({ user }) {
  if (user === undefined) {
    return (
      <nav className="navbar" aria-label="Main">
        <span className="navbar-brand">ChalkedIn</span>
      </nav>
    )
  }

  if (user === null) {
    return (
      <nav className="navbar" aria-label="Main">
        <span className="navbar-brand">ChalkedIn</span>
        <NavLink className="navbar-link" to="/login">Log in</NavLink>
      </nav>
    )
  }

  return (
    <nav className="navbar" aria-label="Main">
      <span className="navbar-brand">ChalkedIn</span>
      <div className="navbar-links">
        <NavLink className="navbar-link" to={dashboardPath(user.role)}>Dashboard</NavLink>
        {/* `end` so someone else's profile (/profile/7) doesn't mark this link as current */}
        <NavLink className="navbar-link" to="/profile" end>My profile</NavLink>
      </div>
      <span className="navbar-user">{user.username}</span>
      {/* Does nothing yet as the logout request is being added on another branch. */}
      <button type="button" className="navbar-button">Log out</button>
    </nav>
  )
}

export default NavBar
