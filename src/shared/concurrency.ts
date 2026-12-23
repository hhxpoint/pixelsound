/**
 * Runs async producer functions with bounded concurrency, preserving input
 * order in the results. Rejections propagate after all in-flight tasks
 * settle, so a failing batch still lets successful work complete.
 *
 * Implemented in-repo (no runtime dependency) because both batch probes need
 * it and the app's dependency policy is stdlib-first.
 */
export async function mapWithConcurrency<TIn, TOut>(
  items: readonly TIn[],
  limit: number,
  worker: (item: TIn, index: number) => Promise<TOut>
): Promise<TOut[]> {
  const results = new Array<TOut | undefined>(items.length)
  const errors: Array<{ index: number; error: unknown }> = []
  const effectiveLimit = Math.max(1, Math.min(limit, items.length))
  let next = 0

  const runners = Array.from({ length: effectiveLimit }, async () => {
    while (next < items.length) {
      const index = next
      next += 1
      try {
        results[index] = await worker(items[index], index)
      } catch (error) {
        errors.push({ index, error })
      }
    }
  })

  await Promise.all(runners)
  if (errors.length) {
    // Surface the first input-ordered rejection, matching allSettled
    // semantics of "something failed" while keeping successful results.
    throw errors[0].error
  }
  return results as TOut[]
}

/**
 * Rejection-tolerant variant used by batch probes: returns per-item
 * outcomes so callers can log failures and keep the rest.
 */
export async function settleWithConcurrency<TIn, TOut>(
  items: readonly TIn[],
  limit: number,
  worker: (item: TIn, index: number) => Promise<TOut>
): Promise<Array<PromiseSettledResult<TOut>>> {
  const results = new Array<PromiseSettledResult<TOut>>(items.length)
  const effectiveLimit = Math.max(1, Math.min(limit, items.length))
  let next = 0

  const runners = Array.from({ length: effectiveLimit }, async () => {
    while (next < items.length) {
      const index = next
      next += 1
      try {
        results[index] = { status: 'fulfilled', value: await worker(items[index], index) }
      } catch (error) {
        results[index] = { status: 'rejected', reason: error }
      }
    }
  })

  await Promise.all(runners)
  return results
}
