import { bucket } from './decode'
import { allPages, isObject, request } from './http'

interface Assignment {
  contractId: string
  bucketId: string
  assigned: boolean
}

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
  assign: (body: Assignment) =>
    request(
      'bucket/assignment',
      { method: 'PUT', body: JSON.stringify(body) },
      (value) => {
        if (!isObject(value) || value.assigned !== body.assigned)
          throw new Error('Invalid assignment')
        return body
      }
    )
}
