interface MiniMessage {
  id: string;
  parent_message_id: string | null;
  created_at: string;
}

/**
 * Traces the active branch path for a session.
 * - If targetMessageId is specified: walks UP from that message to the root,
 *   and walks DOWN from that message using the newest child node at each branch.
 * - If targetMessageId is null or not found: starts from the default leaf (the latest message
 *   in the session) and walks UP to the root.
 */
export function calculateActivePath(
  messages: MiniMessage[],
  targetMessageId?: string | null
): Set<string> {
  const activePath = new Set<string>();
  if (messages.length === 0) return activePath;

  const messageMap = new Map(messages.map((m) => [m.id, m]));

  let startId = targetMessageId;

  // If targetMessageId is not specified or not in list, find the default leaf (newest message)
  if (!startId || !messageMap.has(startId)) {
    const sorted = [...messages].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    startId = sorted[sorted.length - 1].id;
  }

  // Step 1: Walk UP to root
  let current: string | null = startId;
  while (current && !activePath.has(current)) {
    activePath.add(current);
    const msg = messageMap.get(current);
    current = msg?.parent_message_id ?? null;
  }

  // Step 2: Walk DOWN from startId if specified and has children
  const childMap = new Map<string | null, MiniMessage[]>();
  for (const msg of messages) {
    const parentKey = msg.parent_message_id;
    if (!childMap.has(parentKey)) childMap.set(parentKey, []);
    childMap.get(parentKey)!.push(msg);
  }

  let downCurrent: string | null = startId;
  while (downCurrent) {
    const children: MiniMessage[] = childMap.get(downCurrent) ?? [];
    if (children.length === 0) break;

    // Sort children by created_at to pick the newest child as default active
    const sortedChildren: MiniMessage[] = [...children].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    const newestChild: MiniMessage = sortedChildren[sortedChildren.length - 1];
    if (activePath.has(newestChild.id)) break;
    activePath.add(newestChild.id);
    downCurrent = newestChild.id;
  }

  return activePath;
}
