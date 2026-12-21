import { type DragEvent } from 'react'

export const CONTRACT_DRAG_TYPE = 'application/x-expentrac-contract'

export const dragContract =
  (contractId: string) => (event: DragEvent<HTMLElement>) => {
    event.dataTransfer.setData(CONTRACT_DRAG_TYPE, contractId)
    event.dataTransfer.effectAllowed = 'move'
  }

export const isContractDrag = (event: {
  dataTransfer: Pick<DataTransfer, 'types'> | null
}) => !!event.dataTransfer?.types.includes(CONTRACT_DRAG_TYPE)
