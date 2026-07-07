// Structured element metadata. This is the ONLY place canvas touches structured
// data — it's a pointer (domainType/domainId), never a copy of the record. The
// actual roadmap_node / doc_embed rows live outside this module.

export type DomainType = "roadmap_node" | "doc_embed";

export interface DomainMeta {
  domainType: DomainType;
  domainId: string;
  nodeVersion: number;
}

type ElementLike = {
  id: string;
  groupIds?: readonly string[];
  customData?: Record<string, unknown> | null;
};

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `dom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getDomainMeta(el: ElementLike): DomainMeta | null {
  const cd = el.customData;
  if (!cd || typeof cd !== "object") return null;
  const domainType = (cd as Record<string, unknown>).domainType;
  const domainId = (cd as Record<string, unknown>).domainId;
  if (
    (domainType === "roadmap_node" || domainType === "doc_embed") &&
    typeof domainId === "string"
  ) {
    const nodeVersion = (cd as Record<string, unknown>).nodeVersion;
    return {
      domainType,
      domainId,
      nodeVersion: typeof nodeVersion === "number" ? nodeVersion : 1,
    };
  }
  return null;
}

/** The key that identifies a single logical domain object on the canvas. */
function groupKey(el: ElementLike): string {
  return el.groupIds && el.groupIds.length > 0 ? `g:${el.groupIds[0]}` : `e:${el.id}`;
}

/**
 * Ensures no two distinct element-groups share the same `domainId`. When a
 * roadmap-node / doc-embed group is duplicated, Excalidraw copies its
 * `customData` verbatim (same domainId) onto new elements — this reassigns a
 * fresh domainId to the copy so duplication creates a NEW domain object, per
 * the roadmap sync rules. Returns a new array only when something changed.
 */
export function dedupeDomainIds<T extends ElementLike>(
  elements: readonly T[],
): { elements: readonly T[]; changed: boolean } {
  const claimedBy = new Map<string, string>(); // domainId -> groupKey that owns it
  const remap = new Map<string, string>(); // groupKey -> freshly assigned domainId
  let changed = false;

  for (const el of elements) {
    const meta = getDomainMeta(el);
    if (!meta) continue;
    const key = groupKey(el);

    if (remap.has(key)) continue; // group already handled

    const owner = claimedBy.get(meta.domainId);
    if (owner === undefined) {
      claimedBy.set(meta.domainId, key);
    } else if (owner !== key) {
      // domainId already owned by a different group → this is a duplicate.
      const fresh = newId();
      remap.set(key, fresh);
      claimedBy.set(fresh, key);
      changed = true;
    }
  }

  if (!changed) return { elements, changed: false };

  const next = elements.map((el) => {
    const key = groupKey(el);
    const fresh = remap.get(key);
    if (!fresh || !getDomainMeta(el)) return el;
    return {
      ...el,
      customData: { ...(el.customData ?? {}), domainId: fresh },
    } as T;
  });

  return { elements: next, changed: true };
}
