import { parseCategoryFields } from "../events/service";
import type { CategoryField } from "../events/schemas";
import { prisma } from "../db";

export type CategoryOption = { id: string; slug: string; name: string };

export async function listCategories(): Promise<CategoryOption[]> {
  return prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, slug: true, name: true },
  });
}

export type CategoryWithCount = CategoryOption & {
  sortOrder: number;
  upcoming: number;
};

export async function listCategoriesWithCounts(
  now: Date = new Date(),
): Promise<CategoryWithCount[]> {
  const rows = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      sortOrder: true,
      _count: {
        select: {
          events: {
            where: { status: "ACTIVE", hiddenAt: null, startsAt: { gt: now } },
          },
        },
      },
    },
  });
  return rows.map(({ _count, ...c }) => ({ ...c, upcoming: _count.events }));
}

export type CategoryForForm = CategoryOption & {
  sortOrder: number;
  fields: CategoryField[];
};

export async function listCategoriesForForm(): Promise<CategoryForForm[]> {
  const rows = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    sortOrder: c.sortOrder,
    fields: parseCategoryFields(c.fields),
  }));
}
