import type { CurrentUser } from "../auth";
import { prisma } from "../db";

export async function listOwnedCommunities(
  user: CurrentUser,
): Promise<{ id: string; name: string }[]> {
  return prisma.community.findMany({
    where: { ownerId: user.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
