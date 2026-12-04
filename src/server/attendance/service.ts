import type { CurrentUser } from "../auth";
import { prisma } from "../db";
import { DomainError } from "../errors";

export async function markAttendance(
  user: CurrentUser,
  applicationId: string,
  present: boolean,
  now: Date = new Date(),
): Promise<string> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      event: { select: { id: true, organizerId: true, startsAt: true } },
    },
  });
  if (!app) throw new DomainError("NOT_FOUND");
  if (app.event.organizerId !== user.id) throw new DomainError("FORBIDDEN");
  if (app.status !== "ACCEPTED" || now < app.event.startsAt) {
    throw new DomainError("INVALID_STATE");
  }
  await prisma.attendance.upsert({
    where: { applicationId },
    create: { applicationId, present, markedById: user.id, markedAt: now },
    update: { present, markedById: user.id, markedAt: now },
  });
  return app.event.id;
}
