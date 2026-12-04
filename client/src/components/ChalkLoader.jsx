// [GenAI Use] Prompt: "Develop a signature loading animation where chalk dust wipes the ChalkedIn name. Show a chalk stick writing the word, make the erase a big puff of chalk, and load everything from the chalk cloud. Keep the chalky stuff still visible and improve text visibility. Make sure it's the polished final version with chalk dust."
// [GenAI Use] LLM Response Start
import { useEffect, useRef, useState } from 'react'
import { startChalkLoader } from './chalkLoaderEngine.js'
import './ChalkLoader.css'

// The chalkboard around the whole app: the page (children), the chalk tray at the foot of the
// board, and the loading animation that plays once when the app first opens. It is mounted
// once in main.jsx, outside the routes, so moving between pages never replays it.
// The page renders and loads its data underneath from the start; the animation only hides it
// until the reveal. A click or key press skips straight to the page.
function ChalkLoader({ children }) {
  const [done, setDone] = useState(false)
  // If the animation can't start (no canvas, say), the page shows at once and the tray
  // shows its drawn eraser instead of the animated one.
  const [failed, setFailed] = useState(false)
  const destRef = useRef(null)
  const stageRef = useRef(null)
  const cvRef = useRef(null)
  const ledgeRef = useRef(null)
  const thingsRef = useRef(null)
  const settleRef = useRef(null)
  const trayRef = useRef(null)
  const resRef = useRef(null)
  const srRef = useRef(null)

  useEffect(() => {
    let stop = () => {}
    try {
      stop = startChalkLoader(
        {
          dest: destRef.current,
          stage: stageRef.current,
          cv: cvRef.current,
          ledge: ledgeRef.current,
          things: thingsRef.current,
          settleCv: settleRef.current,
          trayCv: trayRef.current,
          resCv: resRef.current,
          srEl: srRef.current,
        },
        () => setDone(true),
      )
    } catch {
      const dest = destRef.current
      dest.style.opacity = ''
      dest.style.maskImage = dest.style.webkitMaskImage = ''
      setFailed(true)
      setDone(true)
    }
    return () => stop()
  }, [])

  return (
    <div className={done ? 'chalk-board' : 'chalk-board chalk-board-loading'}>
      <canvas className="chalk-residue" ref={resRef} aria-hidden="true" />
      <div className="chalk-dest" ref={destRef}>
        {children}
      </div>

      <div className="chalk-tray" ref={ledgeRef} aria-hidden="true">
        <svg className="chalk-tray-floor" preserveAspectRatio="none">
          <defs>
            <filter id="fdust" x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9 0.5" numOctaves="2" seed="3" />
              <feColorMatrix values="0 0 0 0 .9  0 0 0 0 .9  0 0 0 0 .88  0 0 0 .55 -.24" />
            </filter>
          </defs>
          <rect width="100%" height="100%" filter="url(#fdust)" />
        </svg>
        <canvas className="chalk-tray-settle" ref={settleRef} />
        <svg className="chalk-tray-things" ref={thingsRef} viewBox="0 0 340 30" width="340" height="30">
          <defs>
            <filter id="rough" x="-5%" y="-30%" width="110%" height="160%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="12" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="1.1" result="d" />
              <feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.7 0 0 0 1.32" result="m" />
              <feComposite in="d" in2="m" operator="in" />
            </filter>
            <filter id="felt" x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency="1.4 0.35" numOctaves="2" seed="5" />
              <feColorMatrix values="0 0 0 0 .93  0 0 0 0 .92  0 0 0 0 .9  0 0 0 .9 -.32" />
            </filter>
            <filter id="speck" x="-20%" y="-50%" width="140%" height="200%">
              <feGaussianBlur stdDeviation=".5" />
            </filter>
          </defs>
          {/* dust left on the ledge */}
          <g fill="#E6E4DE" opacity=".55" filter="url(#speck)">
            <ellipse cx="22" cy="27" rx="14" ry="1.6" />
            <ellipse cx="118" cy="27.5" rx="22" ry="1.4" />
            <ellipse cx="300" cy="27.4" rx="34" ry="1.8" />
            <circle cx="70" cy="27" r=".9" />
            <circle cx="76" cy="26.6" r=".6" />
            <circle cx="160" cy="27.2" r=".8" />
            <circle cx="236" cy="27.4" r=".7" />
          </g>
          {/* matte sticks: the first (.tstick) is the one picked up to write the name */}
          <g filter="url(#rough)">
            <rect className="tstick" x="8" y="19" width="62" height="7.5" rx="1" fill="#ECEAE3" />
            <rect className="tstick" x="8" y="19" width="2.2" height="7.5" fill="#D2D0C9" />
            <rect x="78" y="19.4" width="30" height="7.2" rx="2.4" fill="#E7E5DE" />
            <rect x="116" y="19.8" width="19" height="6.8" rx="2.2" fill="#E2E0D9" />
            <rect x="144" y="19" width="58" height="7.5" rx="1" fill="#E7836F" />
            <rect x="144" y="19" width="2.2" height="7.5" fill="#C9675A" />
            <rect className="tstick" x="8" y="25" width="62" height="1.5" fill="rgba(0,0,0,.12)" />
            <rect x="144" y="25" width="58" height="1.5" fill="rgba(0,0,0,.12)" />
          </g>
          {/* felt eraser: drawn on the canvas below while the animation runs, so hidden here */}
          <g transform="translate(226 0)" style={failed ? undefined : { display: 'none' }}>
            <rect x="0" y="5" width="108" height="13" rx="2" fill="#1E1F21" />
            <rect x="0" y="5" width="108" height="1.2" rx=".6" fill="#3E4043" />
            <rect x="0" y="16.6" width="108" height="1.4" fill="#141516" />
            <rect x="1.5" y="18" width="105" height="9" fill="#7E7C76" />
            <rect x="1.5" y="18" width="105" height="9" filter="url(#felt)" />
            <rect x="1.5" y="18" width="105" height="1" fill="rgba(0,0,0,.4)" />
          </g>
        </svg>
        <canvas className="chalk-tray-eraser" ref={trayRef} />
      </div>

      <div className="chalk-stage" ref={stageRef} aria-hidden="true">
        <canvas ref={cvRef} />
      </div>
      <p className="chalk-sr" role="status" ref={srRef}>
        Loading ChalkedIn
      </p>
    </div>
  )
}

export default ChalkLoader
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I went through several rounds of feedback. I asked for the chalk stick writing the name, a bigger puff on the erase, and the page forming out of the cloud, plus clearer text over the leftover chalk. I checked that it plays once on first load and doesn't delay the page's data.
