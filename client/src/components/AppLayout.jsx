import { useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import { getCurrentUser } from '../api/auth.js'
import NavBar from './NavBar.jsx'

// Wraps every logged-in page: the nav bar on top, then the page itself (<Outlet />).
// It loads the user once; moving between pages inside it keeps the same user.
function AppLayout() {
  // undefined while loading, then the user or null (not logged in, or the request failed)
  const [user, setUser] = useState(undefined)

  useEffect(() => {
    let ignore = false // stops state updates if the layout closes mid-request
    getCurrentUser()
      .then((me) => {
        if (!ignore) setUser(me)
      })
      .catch(() => {
        if (!ignore) setUser(null)
      })
    return () => {
      ignore = true
    }
  }, [])

  return (
    <>
      <NavBar user={user} />
      <Outlet />
    </>
  )
}

export default AppLayout
