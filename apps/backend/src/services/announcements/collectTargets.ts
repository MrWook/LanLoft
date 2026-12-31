import {
  AnnouncementTargetKind,
  type AnnouncementTarget,
} from '@repo/shared/src/api/general/announcements/announcementTargets.schema'

// The picked users are targets of the kind user, and a target named twice is one target.
export default function collectTargets(
  userIds: number[] | undefined,
  targets: AnnouncementTarget[] | undefined,
): AnnouncementTarget[] {
  const byKey = new Map<string, AnnouncementTarget>()
  for (const target of [
    ...(userIds ?? []).map((id) => ({ kind: AnnouncementTargetKind.USER, id })),
    ...(targets ?? []),
  ]) {
    byKey.set(`${target.kind}:${target.id}`, target)
  }
  return [...byKey.values()]
}
