import { collectionService } from '@/services/collectionService'
import { listService } from '@/services/listService'
import { getUnreadCount } from '@/services/notificationService'
import type { Collection, CuratedList } from '@/types'

// The signed-in person's collections and lists, and how many notifications are unread.
export const shelf = $state({ collections: [] as Collection[], lists: [] as CuratedList[], unread: 0 })

export async function loadShelf() {
  await Promise.allSettled([
    collectionService.listCollections().then((c) => { shelf.collections = c }),
    listService.listLists().then((l) => { shelf.lists = l }),
    refreshUnread(),
  ])
}
export const refreshUnread = () => getUnreadCount().then((n) => (shelf.unread = n), () => {})
export function forgetShelf() {
  shelf.collections = []
  shelf.lists = []
  shelf.unread = 0
}

/** A collection and all that is in it, by id. */
export const subtreeIds = (all: Collection[], id: number): number[] => [
  id,
  ...all.filter((c) => c.parent_id === id).flatMap((c) => subtreeIds(all, c.id)),
]

export async function createCollection(name: string, parentId?: number | null) {
  const c = await collectionService.createCollection(name, parentId)
  shelf.collections.push(c)
  return c
}
export async function renameCollection(id: number, name: string) {
  await collectionService.renameCollection(id, name)
  shelf.collections = shelf.collections.map((c) => (c.id === id ? { ...c, name } : c))
}
export async function moveCollection(id: number, parentId: number | null) {
  await collectionService.moveCollection(id, parentId)
  shelf.collections = shelf.collections.map((c) => (c.id === id ? { ...c, parent_id: parentId } : c))
}
export async function deleteCollection(id: number) {
  await collectionService.deleteCollection(id)
  const gone = new Set(subtreeIds(shelf.collections, id))
  shelf.collections = shelf.collections.filter((c) => !gone.has(c.id))
}

export async function createList(title: string, description?: string) {
  const l = await listService.createList(title, description)
  shelf.lists.push(l)
  return l
}
export async function updateList(id: number, title: string, description?: string, official?: boolean) {
  await listService.updateList(id, title, description, official)
  shelf.lists = shelf.lists.map((l) => (l.id === id ? { ...l, title, description, ...(official === undefined ? {} : { official }) } : l))
}
export async function deleteList(id: number) {
  await listService.deleteList(id)
  shelf.lists = shelf.lists.filter((l) => l.id !== id)
}
