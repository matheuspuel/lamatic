import type { ApiTokenId } from "@lamatic/shared"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { Button, Card, CodeBlock, ErrorText, Input, Label } from "../components/ui.tsx"
import { errorMessage, rpc } from "../rpc.ts"

export const TokensPage = () => {
  const queryClient = useQueryClient()
  const [name, setName] = useState("")

  const tokens = useQuery({
    queryKey: ["tokens"],
    queryFn: () => rpc((client) => client.ListApiTokens())
  })

  const create = useMutation({
    mutationFn: () => rpc((client) => client.CreateApiToken({ name })),
    onSuccess: () => {
      setName("")
      void queryClient.invalidateQueries({ queryKey: ["tokens"] })
    }
  })

  const revoke = useMutation({
    mutationFn: (id: ApiTokenId) => rpc((client) => client.RevokeApiToken({ id })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tokens"] })
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    create.mutate()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="mb-1 text-lg font-semibold">Create an API token</h2>
        <p className="mb-4 text-sm text-slate-500">API tokens let the SDK and HTTP API run your workflows.</p>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label htmlFor="token-name">Token name</Label>
            <Input id="token-name" required value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <ErrorText error={create.error ? errorMessage(create.error) : null} />
          <Button type="submit" disabled={create.isPending}>
            Create token
          </Button>
        </form>
        {create.data && (
          <div className="mt-6 space-y-2">
            <p className="text-sm font-medium text-amber-700">
              Copy your token now. It won't be shown again.
            </p>
            <CodeBlock testId="new-token">{create.data.token}</CodeBlock>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-semibold">Active tokens</h2>
        {tokens.isPending ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : tokens.error ? (
          <ErrorText error={errorMessage(tokens.error)} />
        ) : tokens.data.length === 0 ? (
          <p className="text-sm text-slate-500">No tokens yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100" data-testid="token-list">
            {tokens.data.map((token) => (
              <li key={token.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">{token.name}</p>
                  <p className="font-mono text-xs text-slate-500">
                    {token.prefix}… · {token.lastUsedAt ? `last used ${new Date(token.lastUsedAt).toLocaleString()}` : "never used"}
                  </p>
                </div>
                <Button variant="danger" disabled={revoke.isPending} onClick={() => revoke.mutate(token.id)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
