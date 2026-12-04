import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
// [GenAI Use] Prompt: "Design a custom style for ChalkedIn based on the idea of whiteboards, chalk and the famous Japanese chalk commercial, and give me 5 options to choose from. I like the black slate one: make 5 more versions based on it and drop the others. I like version 1 — apply that CSS/design to our existing frontend."
// [GenAI Use] LLM Response Start
// The shared Refined slate theme. Imported before App so page and component CSS load after it.
import './theme.css'
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I picked the style myself from two rounds of options: black slate over green board and whiteboard, then the refined slate version over 4 other slate variants, because it was the cleanest and kept text readable. I checked that the pages keep their layout and behaviour and that text is readable on the dark board.
import App from './App.jsx'
// [GenAI Use] Prompt: "Develop a signature loading animation where chalk dust wipes the ChalkedIn name. Show a chalk stick writing the word, make the erase a big puff of chalk, and load everything from the chalk cloud. Keep the chalky stuff still visible and improve text visibility. Make sure it's the polished final version with chalk dust."
// [GenAI Use] LLM Response Start
import ChalkLoader from './components/ChalkLoader.jsx'
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I went through several rounds of feedback. I asked for the chalk stick writing the name, a bigger puff on the erase, and the page forming out of the cloud, plus clearer text over the leftover chalk. I checked that it plays once on first load and doesn't delay the page's data.

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* [GenAI Use] Prompt: "Develop a signature loading animation where chalk dust wipes the ChalkedIn name. Show a chalk stick writing the word, make the erase a big puff of chalk, and load everything from the chalk cloud. Keep the chalky stuff still visible and improve text visibility. Make sure it's the polished final version with chalk dust." */}
      {/* [GenAI Use] LLM Response Start */}
      {/* The board, its chalk tray and the loader that plays once on first load, around every page. */}
      <ChalkLoader>
        <App />
      </ChalkLoader>
      {/* [GenAI Use] LLM Response End */}
      {/* [GenAI Use] Reflection: I went through several rounds of feedback. I asked for the chalk stick writing the name, a bigger puff on the erase, and the page forming out of the cloud, plus clearer text over the leftover chalk. I checked that it plays once on first load and doesn't delay the page's data. */}
    </BrowserRouter>
  </StrictMode>,
)
