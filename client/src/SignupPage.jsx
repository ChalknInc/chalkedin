import {useState} from 'react'
import {Link} from 'react-router'

// Login page for students and teachers.
function SignupPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("student");

  function handleSubmit(e) {
    e.preventDefault();
    console.log("Submit Clicked!");
    console.log(`Role: ${role}`);
    console.log(`Username: ${username}`)
    console.log(`Password: ${password}`);
    console.log(`Confirm Password: ${confirmPassword}`)
  }

  return (
    <main className="signup-page">
      <h1>Sign Up Page</h1>

      <form className="signup-form" onSubmit={handleSubmit}>
        <div className="signup-selection" role="radiogroup" aria-label="Sign up as">
          <label>
            <input
              type="radio"
              name="role"
              value="student"
              checked={role === "student"}
              onChange={(e) => setRole(e.target.value)}
            />
            Student
          </label>
          <label>
            <input
              type="radio"
              name="role"
              value="teacher"
              checked={role === "teacher"}
              onChange={(e) => setRole(e.target.value)}
            />
            Teacher
          </label>
        </div>

        <div className="form-field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="confirm-password">Confirm Password</label>
          <input
            id="confirm-password"
            name="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <p>
          or <Link to="/login">Login</Link>
        </p>

        <button type="submit">Submit</button>
      </form>
   </main>
  )
}

export default SignupPage
