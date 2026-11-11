import {useState} from 'react'
import {Link, useNavigate} from 'react-router'

// Login page for students and teachers.
function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");

  // Error message variable
  const [error, setError] = useState("");
  // True while waiting for the server, so Submit can't be clicked twice.
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Don't contact the server if a field is empty.
    if (!username || !password) {
      setError("Please enter your username and password");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (res.status === 401) {
        setError("Invalid username or password");
        setUsername("");
        setPassword("");
      } else if (res.status === 400) {
        setError("Please enter your username and password");
      } else if (!res.ok) {
        setError("Something went wrong. Please try again.");
      } else {
        // Logged in: teachers go to their dashboard, everyone else to the student dashboard.
        // Uses the role the server sent, not the radio button, since the
        // radio choice isn't checked against the account.
        const data = await res.json();
        const destination = data.user.role === "teacher" ? "/teacher-dashboard" : "/dashboard";
        navigate(destination, { state: { user: data.user } });
      }
    } catch {
      // fetch throws when the server can't be reached.
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <h1>Login Page</h1>

      {error && <p role="alert">{error}</p>}

      <form className="login-form" onSubmit={handleSubmit}>
        <div className="login-selection" role="radiogroup" aria-label="Log in as">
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <p>
          or <Link to="/signup">Sign Up</Link>
        </p>

        <button type="submit" disabled={submitting}>Submit</button>
        <button type="button" className="forgot-password">
          Forgot password
        </button>
      </form>
   </main>
  )
}

export default LoginPage
