'use client'

import { BucketContents } from '@components/bucket/contents'
import { useBucket } from '@components/bucket/context'
import { BucketDelete } from '@components/bucket/delete'
import { BucketForm } from '@components/bucket/form'
import { ButtonLink } from '@components/button-link'
import { PageSkeleton } from '@components/dashboard/skeletons'
import { Button } from '@components/ui/button'
import { PinLeftIcon } from '@radix-ui/react-icons'
import { Edit } from 'lucide-react'
import { useParams } from 'next/navigation'

export default function Page() {
  const { id } = useParams<{ id: string }>()
  const { entry, isLoading, error } = useBucket(id)

  if (isLoading) return <PageSkeleton kind="detail" />
  if (error && !entry) return <p role="alert">{error.message}</p>
  if (!entry) return <p>Bucket not found.</p>

  const { bucket, loans, subs } = entry

  return (
    <>
      <h1 className="col-span-2 break-words pb-4 text-5xl xl:col-span-4">
        {bucket.name}
      </h1>
      <menu className="col-span-2 flex gap-2 pb-6 xl:col-span-4">
        <ButtonLink href="/dashboard/buckets">
          <PinLeftIcon /> Back
        </ButtonLink>
        <BucketForm bucket={bucket}>
          <Button className="h-auto gap-2 p-2 text-xs" variant="outline">
            <Edit size={12} /> Rename
          </Button>
        </BucketForm>
        <BucketDelete bucket={bucket} />
      </menu>
      <BucketContents bucketId={bucket.id} loans={loans} subs={subs} />
    </>
  )
}
