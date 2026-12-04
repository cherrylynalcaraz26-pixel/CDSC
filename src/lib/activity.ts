// Global "Saving… / Updating… / Deleting…" activity tracker.
//
// Every Supabase request made by the browser client goes through
// `trackedFetch` (wired in lib/supabase/client.ts). Writes to the database
// (POST / PATCH / DELETE on /rest/v1) are counted here, and the
// <ActivityIndicator /> mounted in the root layout shows a small status pill
// while they run, then a brief "Saved ✓" / "Updated ✓" / "Deleted ✓" result.
// Reads (GET, and read-only RPCs) are ignored so browsing never flashes it.
//
// One user action (e.g. "Update DR") often makes several writes: update the
// record, delete and re-insert its lines, adjust stock. Those are grouped into
// ONE operation and shown with ONE label, so an update never ends on
// "Deleted" or "Added" just because that happened to be its last step:
//   • writes that start within a short gap of each other form one operation;
//   • the label is chosen for the whole operation — "Updated" if any record
//     was changed, else "Saved" if anything was inserted, else "Deleted";
//   • code that knows the intent can say so with runActivity('updating', fn)
//     or armActivity('deleting') (used by the shared delete confirmation).

export type ActivityKind = 'saving' | 'updating' | 'deleting'
export type ActivityState =
  | { phase: 'idle' }
  | { phase: 'busy'; kind: ActivityKind; count: number }
  | { phase: 'done'; kind: ActivityKind; ok: boolean }

const READ_ONLY_RPC = new Set(['public_catalog', 'next_client_number', 'get_supabase_storage_stats'])

/** Writes that start within this many ms of the previous one finishing belong to the same action. */
const GROUP_GAP_MS = 400

interface Operation {
  seen: Set<ActivityKind>
  forced: ActivityKind | null
  pending: number
  failed: boolean
}

let op: Operation | null = null
let state: ActivityState = { phase: 'idle' } as ActivityState
let finishTimer: ReturnType<typeof setTimeout> | null = null
let idleTimer: ReturnType<typeof setTimeout> | null = null
let forcedKind: ActivityKind | null = null
let runDepth = 0
let armed: { kind: ActivityKind; until: number } | null = null
const listeners = new Set<() => void>()

function emit(next: ActivityState) {
  state = next
  listeners.forEach(l => l())
}

export function subscribeActivity(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
export const getActivity = () => state
const IDLE: ActivityState = { phase: 'idle' }
export const getServerActivity = (): ActivityState => IDLE

function labelOf(o: Operation): ActivityKind {
  if (o.forced) return o.forced
  if (o.seen.has('updating')) return 'updating'
  if (o.seen.has('saving')) return 'saving'
  return 'deleting'
}

function clearTimers() {
  if (finishTimer) { clearTimeout(finishTimer); finishTimer = null }
  if (idleTimer) { clearTimeout(idleTimer); idleTimer = null }
}

function ensureOp(): Operation {
  if (!op) {
    clearTimers()
    let forced = forcedKind
    if (!forced && armed && armed.until > Date.now()) forced = armed.kind
    armed = null
    op = { seen: new Set(), forced, pending: 0, failed: false }
  } else if (finishTimer) {
    clearTimeout(finishTimer); finishTimer = null
  }
  return op
}

function finish() {
  const o = op
  if (!o) return
  op = null
  emit({ phase: 'done', kind: labelOf(o), ok: !o.failed })
  idleTimer = setTimeout(() => emit(IDLE), o.failed ? 2600 : 1400)
}

function maybeFinish(immediate = false) {
  const o = op
  if (!o || o.pending > 0 || runDepth > 0) return
  if (immediate) { finish(); return }
  if (finishTimer) clearTimeout(finishTimer)
  finishTimer = setTimeout(() => { finishTimer = null; if (op && op.pending === 0 && runDepth === 0) finish() }, GROUP_GAP_MS)
}

function begin(kind: ActivityKind) {
  const o = ensureOp()
  o.seen.add(kind)
  o.pending++
  emit({ phase: 'busy', kind: labelOf(o), count: o.pending })
  return (ok: boolean) => {
    o.pending--
    if (!ok) o.failed = true
    if (op !== o) return
    if (o.pending > 0) emit({ phase: 'busy', kind: labelOf(o), count: o.pending })
    maybeFinish()
  }
}

/** Run an action and show all of its writes as ONE operation with the given label. */
export async function runActivity<T>(kind: ActivityKind, fn: () => Promise<T>): Promise<T> {
  const prevForced = forcedKind
  forcedKind = kind
  runDepth++
  if (op) op.forced = kind
  try {
    return await fn()
  } finally {
    runDepth--
    forcedKind = prevForced
    if (runDepth === 0) maybeFinish(true)
  }
}

/** Label the NEXT operation that starts within `withinMs` (e.g. right after a delete is confirmed). */
export function armActivity(kind: ActivityKind, withinMs = 3000) {
  armed = { kind, until: Date.now() + withinMs }
}

function classify(input: RequestInfo | URL, init?: RequestInit): ActivityKind | null {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (!url.includes('/rest/v1/')) return null
  const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()
  if (method === 'DELETE') return 'deleting'
  if (method === 'PATCH' || method === 'PUT') return 'updating'
  if (method !== 'POST') return null
  const rpc = url.match(/\/rest\/v1\/rpc\/([\w]+)/)
  if (rpc) return READ_ONLY_RPC.has(rpc[1]) ? null : 'updating'
  const headers = new Headers(init?.headers)
  return /resolution=merge-duplicates/.test(headers.get('Prefer') ?? '') ? 'updating' : 'saving'
}

export const trackedFetch: typeof fetch = async (input, init) => {
  const kind = typeof window === 'undefined' ? null : classify(input, init)
  if (!kind) return fetch(input, init)
  const end = begin(kind)
  try {
    const res = await fetch(input, init)
    end(res.ok)
    return res
  } catch (err) {
    end(false)
    throw err
  }
}
