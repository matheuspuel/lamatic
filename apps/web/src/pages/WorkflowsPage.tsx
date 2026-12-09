import { describeStep, type WorkflowStep } from "@lamatic/shared"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { Button, Card, ErrorText, Input, Label, Select } from "../components/ui.tsx"
import { href, navigate } from "../router.ts"
import { errorMessage, rpc } from "../rpc.ts"

const STEP_TYPES: ReadonlyArray<WorkflowStep["type"]> = ["uppercase", "lowercase", "reverse", "prefix", "suffix"]

const makeStep = (type: WorkflowStep["type"], value: string): WorkflowStep =>
  type === "prefix" || type === "suffix" ? { type, value } : { type }

const CreateWorkflowForm = () => {
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [steps, setSteps] = useState<Array<WorkflowStep>>([])
  const [stepType, setStepType] = useState<WorkflowStep["type"]>("uppercase")
  const [stepValue, setStepValue] = useState("")

  const create = useMutation({
    mutationFn: () => rpc((client) => client.CreateWorkflow({ name, steps })),
    onSuccess: (workflow) => {
      void queryClient.invalidateQueries({ queryKey: ["workflows"] })
      setName("")
      setSteps([])
      navigate({ page: "workflow", id: workflow.id })
    }
  })

  const needsValue = stepType === "prefix" || stepType === "suffix"

  const submit = (event: FormEvent) => {
    event.preventDefault()
    create.mutate()
  }

  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">New workflow</h2>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label htmlFor="workflow-name">Name</Label>
          <Input id="workflow-name" required value={name} onChange={(event) => setName(event.target.value)} />
        </div>

        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700">Steps</span>
          {steps.length === 0 ? (
            <p className="text-sm text-slate-500">No steps yet: the workflow returns its input unchanged.</p>
          ) : (
            <ol className="mb-2 space-y-1" data-testid="draft-steps">
              {steps.map((step, index) => (
                <li key={index} className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5 text-sm">
                  <span className="font-mono">
                    {index + 1}. {describeStep(step)}
                  </span>
                  <button
                    type="button"
                    className="text-xs text-slate-500 hover:text-red-600"
                    onClick={() => setSteps(steps.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-2 flex gap-2">
            <Select
              aria-label="Step type"
              value={stepType}
              onChange={(event) => setStepType(event.target.value as WorkflowStep["type"])}
            >
              {STEP_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
            {needsValue && (
              <Input
                aria-label="Step value"
                placeholder="Text"
                value={stepValue}
                onChange={(event) => setStepValue(event.target.value)}
              />
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSteps([...steps, makeStep(stepType, stepValue)])
                setStepValue("")
              }}
            >
              Add step
            </Button>
          </div>
        </div>

        <ErrorText error={create.error ? errorMessage(create.error) : null} />
        <Button type="submit" disabled={create.isPending}>
          Create workflow
        </Button>
      </form>
    </Card>
  )
}

export const WorkflowsPage = () => {
  const workflows = useQuery({
    queryKey: ["workflows"],
    queryFn: () => rpc((client) => client.ListWorkflows())
  })

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="mb-4 text-lg font-semibold">Your workflows</h2>
        {workflows.isPending ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : workflows.error ? (
          <ErrorText error={errorMessage(workflows.error)} />
        ) : workflows.data.length === 0 ? (
          <p className="text-sm text-slate-500" data-testid="no-workflows">
            No workflows yet. Create your first one.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100" data-testid="workflow-list">
            {workflows.data.map((workflow) => (
              <li key={workflow.id}>
                <a
                  href={href({ page: "workflow", id: workflow.id })}
                  className="flex items-center justify-between py-3 hover:text-indigo-600"
                >
                  <span className="font-medium">{workflow.name}</span>
                  <span className="text-xs text-slate-500">{workflow.steps.length} steps</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <CreateWorkflowForm />
    </div>
  )
}
