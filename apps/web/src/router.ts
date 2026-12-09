import { useEffect, useState } from "react"

/** A tiny hash router: `#/workflows`, `#/workflows/<id>`, `#/tokens`. */
export type Route =
  | { readonly page: "workflows" }
  | { readonly page: "workflow"; readonly id: string }
  | { readonly page: "tokens" }

export const parseRoute = (hash: string): Route => {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean)
  if (parts[0] === "tokens") return { page: "tokens" }
  if (parts[0] === "workflows" && parts[1]) return { page: "workflow", id: decodeURIComponent(parts[1]) }
  return { page: "workflows" }
}

export const href = (route: Route): string => {
  switch (route.page) {
    case "workflows":
      return "#/workflows"
    case "workflow":
      return `#/workflows/${encodeURIComponent(route.id)}`
    case "tokens":
      return "#/tokens"
  }
}

export const navigate = (route: Route) => {
  window.location.hash = href(route)
}

export const useRoute = (): Route => {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener("hashchange", onChange)
    return () => window.removeEventListener("hashchange", onChange)
  }, [])
  return route
}
