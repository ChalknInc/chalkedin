import {useState} from 'react'
import {Link, useNavigate} from 'react-router'
import './SignupPage.css'

// Must match SECURITY_QUESTION in server/src/routes/auth.js. The answer is used to reset a forgotten password.
const SECURITY_QUESTION = "Who is your childhood favorite superhero?";
// The server rejects longer answers.
const MAX_SECURITY_ANSWER_LENGTH = 100;

// Sign-up page for students and teachers.
function SignupPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [role, setRole] = useState("student");

  // Error message variable
  const [error, setError] = useState("");
  // True while waiting for the server, so Submit can't be clicked twice.
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Don't contact the server if a field is empty or the passwords differ.
    if (!username || !password || !confirmPassword || !securityAnswer) {
      setError("Please fill out all fields");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, role, security_answer: securityAnswer }),
      });

      if (res.status === 400 || res.status === 409) {
        // The server's message says what to fix, e.g. "Username is already taken".
        const data = await res.json();
        setError(data.error);
      } else if (!res.ok) {
        setError("Something went wrong. Please try again.");
      } else {
        // Signed up and logged in. Go to profile setup first, so new users can add
        // their basic information; it sends them on to the right dashboard afterwards.
        navigate("/profile?setup=1");
      }
    } catch {
      // fetch throws when the server can't be reached.
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="signup-page">
      <h1>ChalkedIn</h1>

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

        <div className="form-field">
          <label htmlFor="security-answer">{SECURITY_QUESTION}</label>
          <input
            id="security-answer"
            name="security-answer"
            type="text"
            autoComplete="off"
            maxLength={MAX_SECURITY_ANSWER_LENGTH}
            aria-describedby="security-answer-hint"
            value={securityAnswer}
            onChange={(e) => setSecurityAnswer(e.target.value)}
          />
          <p id="security-answer-hint" className="form-field-hint">
            You'll answer this to reset your password if you forget it. 
          </p>
        </div>

        <p>
          or <Link to="/login">Login</Link>
        </p>

        <button type="submit" disabled={submitting}>Sign Up</button>
      </form>
   </main>
  )
}

export default SignupPage
