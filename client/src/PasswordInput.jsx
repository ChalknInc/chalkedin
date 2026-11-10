import {useState} from 'react'

// A labelled password box with a Show/Hide button that reveals what's typed.
function PasswordInput({ id, label, ...inputProps }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={visible ? "text" : "password"} {...inputProps} />
      <button
        type="button"
        className="password-toggle"
        aria-controls={id}
        aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
        onClick={() => setVisible(!visible)}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  )
}

export default PasswordInput
