import type { AuthSession } from "@lamatic/shared"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { Button } from "./components/ui.tsx"
import { AuthPage } from "./pages/AuthPage.tsx"
import { TokensPage } from "./pages/TokensPage.tsx"
import { WorkflowPage } from "./pages/WorkflowPage.tsx"
import { WorkflowsPage } from "./pages/WorkflowsPage.tsx"
import { href, navigate, type Route, useRoute } from "./router.ts"
import { rpc, sessionToken } from "./rpc.ts"

const NavLink = ({ route, current, children }: { route: Route; current: Route; children: string }) => {
  const active = route.page === current.page || (route.page === "workflows" && current.page === "workflow")
  return (
    <a
      href={href(route)}
      className={`rounded-md px-3 py-2 text-sm font-medium ${
        active ? "bg-slate-100 text-slate-900" : "text-slate-500 hover:text-slate-900"
      }`}
    >
      {children}
    </a>
  )
}

export const App = () => {
  const queryClient = useQueryClient()
  const route = useRoute()
  const [token, setToken] = useState(sessionToken.get)

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => rpc((client) => client.Me()),
    enabled: token !== null
  })

  const onAuthenticated = (session: AuthSession) => {
    sessionToken.set(session.token)
    queryClient.clear()
    setToken(session.token)
    navigate({ page: "workflows" })
  }

  const logout = async () => {
    if (token) await rpc((client) => client.Logout({ token })).catch(() => undefined)
    sessionToken.clear()
    queryClient.clear()
    setToken(null)
  }

  if (token === null) return <AuthPage onAuthenticated={onAuthenticated} />
  if (me.isPending) return <p className="p-8 text-sm text-slate-500">Loading…</p>

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <a href={href({ page: "workflows" })} className="text-lg font-semibold">
              Lamatic
            </a>
            <nav className="flex gap-1">
              <NavLink route={{ page: "workflows" }} current={route}>
                Workflows
              </NavLink>
              <NavLink route={{ page: "tokens" }} current={route}>
                API tokens
              </NavLink>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500" data-testid="user-email">
              {me.data?.email}
            </span>
            <Button variant="secondary" onClick={() => void logout()}>
              Log out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        {route.page === "workflows" && <WorkflowsPage />}
        {route.page === "workflow" && <WorkflowPage id={route.id} />}
        {route.page === "tokens" && <TokensPage />}
      </main>
    </div>
  )
}
