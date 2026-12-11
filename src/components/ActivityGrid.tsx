import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { CSSProperties, ReactNode } from 'react'
import type { Activity } from '../data/types.ts'

export default function ActivityGrid({
  activities,
  editing,
  compact,
  onReorder,
  onDragStart,
  renderCard,
}: {
  activities: Activity[]
  editing: boolean
  compact: boolean
  onReorder: (orderedIds: string[]) => void
  onDragStart?: () => void
  renderCard: (activity: Activity) => ReactNode
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = activities.map((activity) => activity.id)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(active.id as string)
    const to = ids.indexOf(over.id as string)
    if (from !== -1 && to !== -1) onReorder(arrayMove(ids, from, to))
  }

  const minColumn = compact ? '15rem' : '20rem'

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div
          className={`mt-3 grid ${compact ? 'gap-2' : 'gap-4'}`}
          style={{
            gridTemplateColumns: `repeat(auto-fill, minmax(min(${minColumn}, 100%), 1fr))`,
          }}
        >
          {activities.map((activity) => (
            <SortableCard key={activity.id} id={activity.id} editing={editing}>
              {renderCard(activity)}
            </SortableCard>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

function SortableCard({
  id,
  editing,
  children,
}: {
  id: string
  editing: boolean
  children: ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !editing,
  })
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
  }

  return (
    <div ref={setNodeRef} style={style} className="h-full">
      {editing ? (
        <div
          {...attributes}
          {...listeners}
          // `touch-none` so a touch-drag reorders the card instead of scrolling the page.
          className={`focus-ring h-full touch-none rounded-2xl ${
            isDragging ? 'cursor-grabbing opacity-80 shadow-lg shadow-black/40' : 'cursor-grab'
          }`}
        >
          <div className="pointer-events-none h-full" inert>
            {children}
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  )
}
