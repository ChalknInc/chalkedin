import {useState} from 'react'
import {Link, useNavigate} from 'react-router'
import { resetPassword } from '../api/auth.js'
import { SECURITY_QUESTION } from '../securityQuestion.js'
import './ForgotPasswordPage.css'

// Forgot password page: the user answers the security question they answered at sign up,
// then picks a new password.
function ForgotPasswordPage() {
  const [username, setUsername] = useState("");
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Error message variable
  const [error, setError] = useState("");
  // True while waiting for the server, so Reset Password can't be clicked twice.
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Don't contact the server if a field is empty or the passwords differ.
    if (!username || !securityAnswer.trim() || !newPassword || !confirmPassword) {
      setError("Please fill out all fields");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(username, securityAnswer, newPassword);
      // The reset doesn't log the user in, so they log in with the new password.
      // The login page shows this message so they know the reset worked.
      navigate("/login", { state: { message: "Your password was reset. Log in with your new password." } });
    } catch (err) {
      // fetch throws a TypeError when the server can't be reached. Otherwise the server's
      // message says what to fix, e.g. a wrong answer or a password that breaks the rules.
      setError(err instanceof TypeError ? "Something went wrong. Please try again." : err.message);
      setSubmitting(false);
    }
  }

  return (
    <main className="forgot-password-page">
      <h1>ChalkedIn</h1>
      <h2>Reset your password</h2>

      {error && <p role="alert">{error}</p>}

      <form className="forgot-password-form" onSubmit={handleSubmit}>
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
          <label htmlFor="security-answer">{SECURITY_QUESTION}</label>
          <input
            id="security-answer"
            name="security-answer"
            type="text"
            autoComplete="off"
            value={securityAnswer}
            onChange={(e) => setSecurityAnswer(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="new-password">New Password</label>
          <input
            id="new-password"
            name="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="confirm-password">Confirm New Password</label>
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
          <Link to="/login">Back to login</Link>
        </p>

        <button type="submit" disabled={submitting}>Reset Password</button>
      </form>
    </main>
  )
}

export default ForgotPasswordPage
