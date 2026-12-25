/**
 * Says the unread count may have moved, from the feed to the badge.
 *
 * They sit in different trees - a page and the shell above it - and this is the
 * whole of what they share. Browser-side state only: nothing subscribes on the
 * server.
 */
const listeners = new Set<() => void>();

export function onUnreadChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function unreadChanged(): void {
  for (const listener of listeners) listener();
}
