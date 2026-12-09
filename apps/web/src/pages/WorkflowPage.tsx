import { describeStep, type WorkflowId } from "@lamatic/shared"
import { useQuery } from "@tanstack/react-query"
import { CodeBlock, Card, ErrorText } from "../components/ui.tsx"
import { href } from "../router.ts"
import { API_URL, errorMessage, rpc } from "../rpc.ts"

const sdkSnippet = (id: string) => `import { createClient } from "@lamatic/sdk"

const lamatic = createClient({
  apiKey: process.env.LAMATIC_API_KEY!,
  baseUrl: "${API_URL}"
})

const run = await lamatic.workflows.run("${id}", { text: "hello" })
console.log(run.output)`

const curlSnippet = (id: string) => `curl -X POST "${API_URL}/v1/workflows/${id}/runs" \\
  -H "Authorization: Bearer $LAMATIC_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"text":"hello"}'`

export const WorkflowPage = ({ id }: { id: string }) => {
  const workflowId = id as WorkflowId
  const workflow = useQuery({
    queryKey: ["workflow", id],
    queryFn: () => rpc((client) => client.GetWorkflow({ id: workflowId }))
  })
  const runs = useQuery({
    queryKey: ["runs", id],
    queryFn: () => rpc((client) => client.ListRuns({ workflowId }))
  })

  if (workflow.isPending) return <p className="text-sm text-slate-500">Loading…</p>
  if (workflow.error) {
    return (
      <Card>
        <ErrorText error={errorMessage(workflow.error)} />
        <a href={href({ page: "workflows" })} className="mt-4 inline-block text-sm text-indigo-600">
          ← Back to workflows
        </a>
      </Card>
    )
  }

  const data = workflow.data
  return (
    <div className="space-y-6">
      <a href={href({ page: "workflows" })} className="text-sm text-indigo-600">
        ← Back to workflows
      </a>
      <Card>
        <h2 className="text-xl font-semibold" data-testid="workflow-name">
          {data.name}
        </h2>
        <p className="mt-1 font-mono text-xs text-slate-500" data-testid="workflow-id">
          {data.id}
        </p>
        <h3 className="mt-6 mb-2 text-sm font-semibold text-slate-700">Steps</h3>
        {data.steps.length === 0 ? (
          <p className="text-sm text-slate-500">No steps.</p>
        ) : (
          <ol className="list-inside list-decimal space-y-1 font-mono text-sm">
            {data.steps.map((step, index) => (
              <li key={index}>{describeStep(step)}</li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <h3 className="mb-2 text-sm font-semibold text-slate-700">Run it with the SDK</h3>
        <p className="mb-3 text-sm text-slate-500">
          Create an API token on the <a href={href({ page: "tokens" })} className="text-indigo-600">API tokens</a>{" "}
          page and use it to run this workflow.
        </p>
        <CodeBlock testId="sdk-snippet">{sdkSnippet(data.id)}</CodeBlock>
        <h3 className="mt-4 mb-2 text-sm font-semibold text-slate-700">…or over HTTP</h3>
        <CodeBlock>{curlSnippet(data.id)}</CodeBlock>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Recent runs</h3>
          <button type="button" className="text-xs text-indigo-600" onClick={() => void runs.refetch()}>
            Refresh
          </button>
        </div>
        {runs.isPending ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : runs.error ? (
          <ErrorText error={errorMessage(runs.error)} />
        ) : runs.data.length === 0 ? (
          <p className="text-sm text-slate-500">No runs yet.</p>
        ) : (
          <table className="w-full text-left text-sm" data-testid="runs">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-1 font-medium">When</th>
                <th className="py-1 font-medium">Input</th>
                <th className="py-1 font-medium">Output</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {runs.data.map((run) => (
                <tr key={run.id}>
                  <td className="py-2 font-sans text-xs text-slate-500">{new Date(run.createdAt).toLocaleString()}</td>
                  <td className="py-2">{run.input}</td>
                  <td className="py-2" data-testid="run-output">
                    {run.output}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
