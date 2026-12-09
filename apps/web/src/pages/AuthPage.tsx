import type { AuthSession } from "@lamatic/shared"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { Button, Card, ErrorText, Input, Label } from "../components/ui.tsx"
import { errorMessage, rpc } from "../rpc.ts"

export const AuthPage = ({ onAuthenticated }: { onAuthenticated: (session: AuthSession) => void }) => {
  const [mode, setMode] = useState<"login" | "signup">("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const mutation = useMutation({
    mutationFn: () =>
      mode === "login"
        ? rpc((client) => client.Login({ email, password }))
        : rpc((client) => client.Signup({ email, password })),
    onSuccess: onAuthenticated
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    mutation.mutate()
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="mb-6 text-center text-2xl font-semibold">Lamatic</h1>
        <Card>
          <div className="mb-6 flex rounded-md bg-slate-100 p-1 text-sm">
            {(["login", "signup"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setMode(value)
                  mutation.reset()
                }}
                className={`flex-1 rounded px-3 py-1.5 font-medium ${
                  mode === value ? "bg-white shadow-sm" : "text-slate-500"
                }`}
              >
                {value === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={mode === "signup" ? 8 : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <ErrorText error={mutation.error ? errorMessage(mutation.error) : null} />
            <Button type="submit" className="w-full" disabled={mutation.isPending}>
              {mode === "login" ? "Log in" : "Create account"}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
