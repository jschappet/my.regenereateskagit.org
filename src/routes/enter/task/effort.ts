import type { WorkEvent } from '$lib/types';

export function taskEffortKey(workspaceId: string, entryId: number) {
 return `${workspaceId}:${entryId}`;
}

export function effortEventKey(event: WorkEvent) {
 const id = event.details?.details?.enter_id;
 return event.details?.activity === 'enter_effort' && typeof id === 'number'
  ? taskEffortKey(event.to_entity, id)
  : undefined;
}

export function effortMinutes(event: WorkEvent) {
 return event.details?.details?.duration_minutes ?? Math.round(event.quantity_value * 60);
}

export function effortTotals(events: WorkEvent[]) {
 const totals = new Map<string, number>();
 for (const event of events) {
  const key = effortEventKey(event);
  if (key) totals.set(key, (totals.get(key) ?? 0) + effortMinutes(event));
 }
 return totals;
}

export function formatEffort(minutes: number) {
 const hours = Math.floor(minutes / 60);
 const remaining = minutes % 60;
 return hours ? `${hours} hr${remaining ? ` ${remaining} min` : ''}` : `${remaining} min`;
}
