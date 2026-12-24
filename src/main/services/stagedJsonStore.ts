import log from 'electron-log/main'
import { writeJsonAtomic } from './jsonFile'

/**
 * Serializes atomic writes while tracking committed vs. desired state.
 * - Callers merge rapid successive updates onto `desired`, never losing a patch.
 * - `committed` (and listeners) only advance after a disk write succeeds.
 * - A failed write rejects its caller's promise, rolls `desired` back when it is
 *   still the newest revision, and never poisons the write chain.
 */
export class StagedJsonStore<T> {
  private committed: T
  private desired: T
  private filePath = ''
  private writeChain: Promise<void> = Promise.resolve()
  private revision = 0

  constructor(
    initial: T,
    private readonly clone: (value: T) => T,
    private readonly label: string
  ) {
    this.committed = clone(initial)
    this.desired = clone(initial)
  }

  attachFile(filePath: string, loaded: T): void {
    this.filePath = filePath
    this.committed = this.clone(loaded)
    this.desired = this.clone(loaded)
  }

  getCommitted(): T {
    return this.clone(this.committed)
  }

  stage(mutator: (current: T) => T): {
    commit: (onCommitted: (value: T) => void) => Promise<T>
  } {
    const rev = ++this.revision
    this.desired = this.clone(mutator(this.clone(this.desired)))
    const snapshot = this.clone(this.desired)

    const run = async (onCommitted: (value: T) => void): Promise<T> => {
      const task = this.writeChain.then(async () => {
        try {
          await writeJsonAtomic(this.filePath, snapshot)
        } catch (error) {
          if (this.revision === rev) {
            this.desired = this.clone(this.committed)
          }
          log.error(`Could not persist ${this.label}`, error)
          throw error
        }
        this.committed = this.clone(snapshot)
      })
      this.writeChain = task.catch(() => undefined)
      await task
      onCommitted(this.getCommitted())
      return this.getCommitted()
    }

    return { commit: run }
  }
}
