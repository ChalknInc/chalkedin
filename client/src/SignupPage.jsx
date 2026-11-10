import {useState} from 'react'
import {Link} from 'react-router'

// Sign-up page for students and teachers.
function SignupPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("student");

  // Error message variable
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Don't contact the server if a field is empty or the passwords differ.
    if (!username || !password || !confirmPassword) {
      setError("Please fill out all fields");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, role }),
      });

      if (res.status === 400 || res.status === 409) {
        // The server's message says what to fix, e.g. "Username is already taken".
        const data = await res.json();
        setError(data.error);
      } else if (!res.ok) {
        setError("Something went wrong. Please try again.");
      }
      // TODO: decide what happens after a successful sign-up (the server has already logged the user in).
    } catch {
      // fetch throws when the server can't be reached.
      setError("Something went wrong. Please try again.");
    }
  }

  return (
    <main className="signup-page">
      <h1>Sign Up Page</h1>

      {error && <p role="alert">{error}</p>}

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
