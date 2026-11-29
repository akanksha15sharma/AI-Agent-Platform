// Rename responses contain a snapshot of messages. Only merge the metadata that
// the rename changed so a delayed response cannot roll back a completed exchange.
export function mergeConversationRename(current, renamed) {
  if (current.id !== renamed.id) return current;
  return { ...current, title: renamed.title,
    updatedAt: new Date(renamed.updatedAt) > new Date(current.updatedAt) ? renamed.updatedAt : current.updatedAt };
}

// A chat response can also arrive after a newer rename response. Keep the newest
// message revision and independently keep the most recent title metadata.
export function mergeConversationSnapshot(current, incoming) {
  if (current.id !== incoming.id || incoming.revision < current.revision) return current;
  return new Date(current.updatedAt) > new Date(incoming.updatedAt)
    ? { ...incoming, title: current.title, updatedAt: current.updatedAt }
    : incoming;
}
