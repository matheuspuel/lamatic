import {
  type CreateWorkflowInput,
  runSteps,
  Workflow,
  type WorkflowId,
  WorkflowNotFound,
  WorkflowRun,
  type WorkflowRunId,
  WorkflowSteps,
  type UserId
} from "@lamatic/shared"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import { Crypto } from "./Crypto.ts"

interface WorkflowRow {
  readonly id: string
  readonly name: string
  readonly steps_json: string
  readonly created_at: string
}

interface RunRow {
  readonly id: string
  readonly workflow_id: string
  readonly input: string
  readonly output: string
  readonly trace_json: string
  readonly created_at: string
}

const decodeSteps = Schema.decodeUnknownEffect(Schema.fromJsonString(WorkflowSteps))
const decodeTrace = Schema.decodeUnknownEffect(Schema.fromJsonString(WorkflowRun.fields.trace))

const toWorkflow = Effect.fnUntraced(function*(row: WorkflowRow) {
  return new Workflow({
    id: row.id as WorkflowId,
    name: row.name,
    steps: yield* decodeSteps(row.steps_json),
    createdAt: row.created_at
  })
})

const toRun = Effect.fnUntraced(function*(row: RunRow) {
  return new WorkflowRun({
    id: row.id as WorkflowRunId,
    workflowId: row.workflow_id as WorkflowId,
    input: row.input,
    output: row.output,
    trace: yield* decodeTrace(row.trace_json),
    createdAt: row.created_at
  })
})

/**
 * Workflow storage and execution. Every query is scoped to the owning user, so
 * a user can never see or run another user's workflows.
 */
const make = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const crypto = yield* Crypto

  const list = Effect.fn("Workflows.list")(function*(userId: UserId) {
    const rows = yield* sql<WorkflowRow>`SELECT * FROM workflows
      WHERE user_id = ${userId} ORDER BY created_at DESC, id`
    return yield* Effect.forEach(rows, toWorkflow)
  })

  const get = Effect.fn("Workflows.get")(function*({ userId, id }: { readonly userId: UserId; readonly id: WorkflowId }) {
    const [row] = yield* sql<WorkflowRow>`SELECT * FROM workflows WHERE id = ${id} AND user_id = ${userId}`
    if (!row) return yield* new WorkflowNotFound({ workflowId: id })
    return yield* toWorkflow(row)
  })

  const create = Effect.fn("Workflows.create")(function*({ userId, input }: { readonly userId: UserId; readonly input: CreateWorkflowInput }) {
    const id = yield* crypto.randomId
    const createdAt = (yield* DateTime.nowAsDate).toISOString()
    yield* sql`INSERT INTO workflows (id, user_id, name, steps_json, created_at)
      VALUES (${id}, ${userId}, ${input.name}, ${JSON.stringify(input.steps)}, ${createdAt})`
    return new Workflow({ id: id as WorkflowId, name: input.name, steps: input.steps, createdAt })
  })

  const run = Effect.fn("Workflows.run")(function*(
    { userId, id, text }: { readonly userId: UserId; readonly id: WorkflowId; readonly text: string }
  ) {
    const workflow = yield* get({ userId, id })
    const result = runSteps(workflow.steps, text)
    const runId = yield* crypto.randomId
    const createdAt = (yield* DateTime.nowAsDate).toISOString()
    yield* sql`INSERT INTO workflow_runs (id, workflow_id, user_id, input, output, trace_json, created_at)
      VALUES (${runId}, ${id}, ${userId}, ${text}, ${result.output}, ${JSON.stringify(result.trace)}, ${createdAt})`
    return new WorkflowRun({
      id: runId as WorkflowRunId,
      workflowId: id,
      input: text,
      output: result.output,
      trace: result.trace,
      createdAt
    })
  })

  const listRuns = Effect.fn("Workflows.listRuns")(function*({ userId, id }: { readonly userId: UserId; readonly id: WorkflowId }) {
    yield* get({ userId, id })
    const rows = yield* sql<RunRow>`SELECT * FROM workflow_runs
      WHERE workflow_id = ${id} AND user_id = ${userId}
      ORDER BY created_at DESC, id LIMIT 50`
    return yield* Effect.forEach(rows, toRun)
  })

  return { list, get, create, run, listRuns } as const
})

export class Workflows extends Context.Service<Workflows, Effect.Success<typeof make>>()("@lamatic/server/Workflows") {
  static readonly layer = Layer.effect(Workflows)(make)
}
