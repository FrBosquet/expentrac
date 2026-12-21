import { bucket } from './decode'
import { allPages, isObject, request } from './http'

const path = (id: string) => `bucket/${encodeURIComponent(id)}`

export const bucketSdk = {
  get: (signal?: AbortSignal) => allPages('bucket', bucket, signal),
  create: (name: string) =>
    request(
      'bucket',
      { method: 'POST', body: JSON.stringify({ name }) },
      bucket
    ),
  rename: (id: string, name: string) =>
    request(
      path(id),
      { method: 'PATCH', body: JSON.stringify({ name }) },
      bucket
    ),
  delete: (id: string) =>
    request(path(id), { method: 'DELETE' }, (value) => {
      if (!isObject(value) || typeof value.id !== 'string')
        throw new Error('Invalid deletion')
      return { id: value.id }
    }),
  // A null bucket takes the contract out of whichever bucket holds it.
  assign: (contractId: string, bucketId: string | null) =>
    request(
      'bucket/assignment',
      { method: 'PUT', body: JSON.stringify({ contractId, bucketId }) },
      (value) => {
        if (!isObject(value) || value.contractId !== contractId)
          throw new Error('Invalid assignment')
        return { contractId, bucketId }
      }
    )
}
