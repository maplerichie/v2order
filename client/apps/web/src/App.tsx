import { useEffect, useState } from "react"
import { User } from "./pages/User"
import { Admin } from "./pages/Admin"

export function App() {
  const [hash, setHash] = useState(window.location.hash)

  useEffect(() => {
    const handleHashChange = () => {
      setHash(window.location.hash)
    }
    
    window.addEventListener("hashchange", handleHashChange)
    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [])

  if (hash.startsWith("#/admin")) {
    return <Admin />
  }

  return <User />
}
