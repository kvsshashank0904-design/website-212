import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { toNum } from "@/lib/format";
import { PageHeader } from "@/components/admin/parts";
import { MenuManager } from "./menu-manager";

export const metadata = { title: "Menu" };

export default async function MenuAdmin() {
  const user = await requirePermission("menu.availability");
  const isAdmin = user.role === "ADMIN";
  const [categories, inventory] = await Promise.all([
    db.menuCategory.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        image: { select: { url: true, thumbUrl: true } },
        items: {
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          include: { image: { select: { url: true, thumbUrl: true } }, recipe: { include: { inventoryItem: { select: { name: true, unit: true } } } } },
        },
      },
    }),
    isAdmin ? db.inventoryItem.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, unit: true } }) : Promise.resolve([]),
  ]);
  const total = categories.reduce((n, c) => n + c.items.length, 0);
  const off = categories.reduce((n, c) => n + c.items.filter((i) => i.availability !== "AVAILABLE").length, 0);

  return (
    <>
      <PageHeader title="Menu" description={`${total} dishes in ${categories.length} categories · ${off} switched off. Changes appear on the website immediately.`} />
      <MenuManager
        isAdmin={isAdmin}
        inventory={inventory}
        categories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          group: c.group,
          description: c.description,
          sortOrder: c.sortOrder,
          isActive: c.isActive,
          image: c.image?.thumbUrl ?? c.image?.url ?? null,
          items: c.items.map((i) => ({
            id: i.id,
            name: i.name,
            slug: i.slug,
            description: i.description,
            price: toNum(i.price),
            diet: i.diet,
            availability: i.availability,
            isFeatured: i.isFeatured,
            tags: i.tags,
            sortOrder: i.sortOrder,
            categoryId: i.categoryId,
            image: i.image?.thumbUrl ?? i.image?.url ?? null,
            recipe: i.recipe.map((r) => ({ id: r.id, name: r.inventoryItem.name, unit: r.inventoryItem.unit, quantity: toNum(r.quantity) })),
          })),
        }))}
      />
    </>
  );
}
