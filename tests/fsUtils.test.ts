import { describe, expect, it, vi } from 'vitest'

const renameMock = vi.fn()

vi.mock('node:fs/promises', () => ({
  rename: (...args: unknown[]) => renameMock(...args)
}))

import { renameWithRetry } from '../src/main/services/fsUtils'

describe('renameWithRetry', () => {
  it('retries transient Windows EPERM/EBUSY errors and succeeds', async () => {
    renameMock.mockReset()
    renameMock
      .mockRejectedValueOnce(Object.assign(new Error('locked'), { code: 'EPERM' }))
      .mockRejectedValueOnce(Object.assign(new Error('locked'), { code: 'EBUSY' }))
      .mockResolvedValueOnce(undefined)

    await expect(renameWithRetry('a.tmp', 'b.jpg')).resolves.toBeUndefined()
    expect(renameMock).toHaveBeenCalledTimes(3)
  }, 10_000)

  it('does not retry non-transient errors like ENOSPC', async () => {
    renameMock.mockReset()
    renameMock.mockRejectedValueOnce(Object.assign(new Error('disk full'), { code: 'ENOSPC' }))
    await expect(renameWithRetry('a.tmp', 'b.jpg')).rejects.toThrow('disk full')
    expect(renameMock).toHaveBeenCalledTimes(1)
  })

  it('gives up after bounded retries on persistent EPERM', async () => {
    renameMock.mockReset()
    renameMock.mockRejectedValue(Object.assign(new Error('always locked'), { code: 'EPERM' }))
    await expect(renameWithRetry('a.tmp', 'b.jpg')).rejects.toThrow('always locked')
    expect(renameMock).toHaveBeenCalledTimes(5)
  }, 10_000)
})
