"use client";

import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Star, Search, FlaskConical, FolderCog } from "lucide-react";
import { ActionButton, ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Badge, Button, Checkbox, DietMark, Input, Select, Textarea, cx } from "@/components/ui";
import { ImageInput } from "@/components/admin/image-input";
import { rupees, qty } from "@/lib/format";
import {
  addRecipeLineAction,
  deleteCategoryAction,
  deleteMenuItemAction,
  removeRecipeLineAction,
  saveCategoryAction,
  saveMenuItemAction,
  setAvailabilityAction,
} from "./actions";

type Item = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  diet: "VEG" | "EGG" | "NON_VEG";
  availability: "AVAILABLE" | "OUT_OF_STOCK" | "UNAVAILABLE";
  isFeatured: boolean;
  tags: string[];
  sortOrder: number;
  categoryId: string;
  image: string | null;
  recipe: { id: string; name: string; unit: string; quantity: number }[];
};
type Cat = { id: string; name: string; slug: string; group: string | null; description: string | null; sortOrder: number; isActive: boolean; image: string | null; items: Item[] };

const AV = [
  ["AVAILABLE", "Available", "bg-leaf text-white"],
  ["OUT_OF_STOCK", "Sold out", "bg-danger text-white"],
  ["UNAVAILABLE", "Paused", "bg-saffron text-ink"],
] as const;

export function MenuManager({ categories, isAdmin, inventory }: { categories: Cat[]; isAdmin: boolean; inventory: { id: string; name: string; unit: string }[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [avail, setAvail] = useState("");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [recipeFor, setRecipeFor] = useState<Item | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return categories
      .filter((c) => !cat || c.id === cat)
      .map((c) => ({ ...c, items: c.items.filter((i) => (!t || i.name.toLowerCase().includes(t)) && (!avail || (avail === "OFF" ? i.availability !== "AVAILABLE" : avail === "FEATURED" ? i.isFeatured : true))) }))
      .filter((c) => c.items.length > 0 || (!t && !avail));
  }, [categories, q, cat, avail]);

  const liveRecipe = recipeFor ? categories.flatMap((c) => c.items).find((i) => i.id === recipeFor.id) ?? recipeFor : null;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a dish…" className="h-10 w-56 pl-9" />
        </label>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 w-52">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select value={avail} onChange={(e) => setAvail(e.target.value)} className="h-10 w-44">
          <option value="">All dishes</option>
          <option value="OFF">Switched off</option>
          <option value="FEATURED">Featured</option>
        </Select>
        {isAdmin ? (
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={() => setCatsOpen(true)}>
              <FolderCog className="size-4" /> Categories
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" /> Add dish
            </Button>
          </div>
        ) : null}
      </div>

      <div className="space-y-6">
        {shown.map((c) => (
          <section key={c.id} className="overflow-hidden rounded-2xl border border-line bg-paper">
            <div className="flex items-center gap-3 border-b border-line bg-cream/40 px-5 py-3">
              <h2 className="font-bold">{c.name}</h2>
              <span className="text-[12.5px] text-muted">
                {c.group} · {c.items.length}
              </span>
              {!c.isActive ? <Badge tone="red">Hidden from website</Badge> : null}
            </div>
            {c.items.length === 0 ? (
              <p className="px-5 py-4 text-[13.5px] text-muted">No dishes in this category.</p>
            ) : (
              <ul className="divide-y divide-line">
                {c.items.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 sm:flex-nowrap sm:px-5">
                    <div className="size-11 shrink-0 overflow-hidden rounded-xl bg-cream">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {i.image ? <img src={i.image} alt="" className="size-full object-cover" loading="lazy" /> : null}
                    </div>
                    <div className="min-w-0 flex-1 basis-[calc(100%-3.5rem)] sm:basis-0">
                      <p className="flex items-center gap-2 font-semibold">
                        <DietMark diet={i.diet} /> <span className="truncate">{i.name}</span>
                        {i.isFeatured ? <Star className="size-3.5 shrink-0 fill-saffron text-saffron" aria-label="Featured" /> : null}
                      </p>
                      <p className="text-[12.5px] text-muted">
                        {rupees(i.price)}
                        {i.recipe.length ? ` · recipe: ${i.recipe.length} ingredient${i.recipe.length > 1 ? "s" : ""}` : ""}
                      </p>
                    </div>
                    {/* One-tap availability */}
                    <div className="flex rounded-full bg-cream p-0.5" role="group" aria-label={`Availability of ${i.name}`}>
                      {AV.map(([v, l, on]) => (
                        <ActionForm key={v} action={setAvailabilityAction} reset={false} className="inline">
                          <input type="hidden" name="id" value={i.id} />
                          <input type="hidden" name="availability" value={v} />
                          <button
                            type="submit"
                            aria-pressed={i.availability === v}
                            className={cx("rounded-full px-2.5 py-1 text-[12px] font-semibold transition", i.availability === v ? on : "text-muted hover:text-ink")}
                          >
                            {l}
                          </button>
                        </ActionForm>
                      ))}
                    </div>
                    {isAdmin ? (
                      <div className="flex gap-1">
                        <button type="button" onClick={() => setRecipeFor(i)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-cream hover:text-ink" title="Recipe / stock usage">
                          <FlaskConical className="size-4" />
                        </button>
                        <button type="button" onClick={() => setEditing(i)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-cream hover:text-ink" title="Edit">
                          <Pencil className="size-4" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Item editor */}
      <Dialog title={editing === "new" ? "Add a dish" : `Edit ${editing ? editing.name : ""}`} wide open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        {(close) => {
          const it = editing && editing !== "new" ? editing : null;
          return (
            <>
              <ActionForm action={saveMenuItemAction} onSuccess={close} className="grid gap-4 sm:grid-cols-[1fr_220px]">
                {it ? <input type="hidden" name="id" value={it.id} /> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField name="name" label="Dish name" className="sm:col-span-2">
                    <Input name="name" defaultValue={it?.name} required />
                  </FormField>
                  <FormField name="categoryId" label="Category">
                    <Select name="categoryId" defaultValue={it?.categoryId ?? (cat || categories[0]?.id)}>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField name="price" label="Price (₹)">
                    <Input name="price" type="number" min={0} step="1" defaultValue={it?.price} required />
                  </FormField>
                  <FormField name="diet" label="Type">
                    <Select name="diet" defaultValue={it?.diet ?? "VEG"}>
                      <option value="VEG">Vegetarian</option>
                      <option value="EGG">Contains egg</option>
                      <option value="NON_VEG">Non-vegetarian</option>
                    </Select>
                  </FormField>
                  <FormField name="availability" label="Availability">
                    <Select name="availability" defaultValue={it?.availability ?? "AVAILABLE"}>
                      <option value="AVAILABLE">Available</option>
                      <option value="OUT_OF_STOCK">Out of stock</option>
                      <option value="UNAVAILABLE">Temporarily unavailable</option>
                    </Select>
                  </FormField>
                  <FormField name="description" label="Short description" className="sm:col-span-2">
                    <Textarea name="description" rows={2} defaultValue={it?.description ?? ""} maxLength={400} />
                  </FormField>
                  <FormField name="tags" label="Tags" hint="Comma separated, e.g. House favourite, Spicy">
                    <Input name="tags" defaultValue={it?.tags.join(", ")} />
                  </FormField>
                  <FormField name="sortOrder" label="Position in category" hint="Lower shows first">
                    <Input name="sortOrder" type="number" min={0} defaultValue={it?.sortOrder} />
                  </FormField>
                  <Checkbox name="isFeatured" defaultChecked={it?.isFeatured} label="Feature on the home page" className="sm:col-span-2" />
                </div>
                <div>
                  <ImageInput current={it?.image} aspect="aspect-[4/5]" />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-line pt-4 sm:col-span-2">
                  <SubmitButton>{it ? "Save changes" : "Add dish"}</SubmitButton>
                </div>
              </ActionForm>
              {it ? (
                <div className="mt-3 flex justify-end">
                  <ActionButton action={deleteMenuItemAction} fields={{ id: it.id }} confirm={`Delete ${it.name}? Past orders keep their record. To hide it temporarily, use "Paused" instead.`} variant="danger">
                    <Trash2 className="size-3.5" /> Delete dish
                  </ActionButton>
                </div>
              ) : null}
            </>
          );
        }}
      </Dialog>

      {/* Recipe editor */}
      <Dialog title={`Recipe · ${liveRecipe?.name ?? ""}`} open={!!recipeFor} onOpenChange={(v) => !v && setRecipeFor(null)}>
        {() =>
          liveRecipe ? (
            <div className="space-y-4">
              <p className="text-[13.5px] text-muted">How much of each ingredient one portion uses. When an order with this dish is marked Completed, these amounts are deducted from stock (once per order).</p>
              {liveRecipe.recipe.length ? (
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {liveRecipe.recipe.map((r) => (
                    <li key={r.id} className="flex items-center justify-between px-4 py-2 text-[14px]">
                      <span>{r.name}</span>
                      <span className="flex items-center gap-2 tabular-nums">
                        {qty(r.quantity)} {r.unit}
                        <ActionButton action={removeRecipeLineAction} fields={{ id: r.id }} variant="ghost">
                          <Trash2 className="size-3.5" />
                        </ActionButton>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-cream/60 px-4 py-3 text-[13.5px] text-muted">No ingredients yet — this dish won&rsquo;t change stock.</p>
              )}
              <ActionForm action={addRecipeLineAction} reset className="grid grid-cols-[1fr_110px_auto] items-end gap-2">
                <input type="hidden" name="menuItemId" value={liveRecipe.id} />
                <FormField name="inventoryItemId" label="Ingredient">
                  <Select name="inventoryItemId">
                    {inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="quantity" label="Per portion">
                  <Input name="quantity" type="number" step="0.001" min="0" placeholder="0.15" />
                </FormField>
                <SubmitButton variant="secondary">Add</SubmitButton>
              </ActionForm>
            </div>
          ) : null
        }
      </Dialog>

      {/* Categories */}
      <Dialog title="Menu categories" wide open={catsOpen} onOpenChange={setCatsOpen}>
        {() => <CategoryEditor categories={categories} />}
      </Dialog>
    </>
  );
}

function CategoryEditor({ categories }: { categories: Cat[] }) {
  const [edit, setEdit] = useState<Cat | "new" | null>(null);
  if (edit) {
    const c = edit === "new" ? null : edit;
    return (
      <ActionForm action={saveCategoryAction} onSuccess={() => setEdit(null)} className="grid gap-4 sm:grid-cols-[1fr_200px]">
        {c ? <input type="hidden" name="id" value={c.id} /> : null}
        <div className="grid gap-4">
          <FormField name="name" label="Name">
            <Input name="name" defaultValue={c?.name} required />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField name="group" label="Group" hint="Breakfast, Snacks, Lunch & Dinner, Specials, Beverages">
              <Input name="group" defaultValue={c?.group ?? ""} list="groups" />
            </FormField>
            <FormField name="sortOrder" label="Order">
              <Input name="sortOrder" type="number" min={0} defaultValue={c?.sortOrder} />
            </FormField>
          </div>
          <datalist id="groups">
            {["Breakfast", "Snacks", "Lunch & Dinner", "Specials", "Beverages"].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <FormField name="description" label="Description">
            <Input name="description" defaultValue={c?.description ?? ""} />
          </FormField>
          <Checkbox name="isActive" defaultChecked={c?.isActive ?? true} label="Show on website" />
        </div>
        <ImageInput current={c?.image} label="Cover photo" />
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton>Save category</SubmitButton>
          <Button type="button" variant="ghost" onClick={() => setEdit(null)}>
            Back
          </Button>
        </div>
      </ActionForm>
    );
  }
  return (
    <div>
      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={() => setEdit("new")}>
          <Plus className="size-4" /> New category
        </Button>
      </div>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-7 text-[12px] tabular-nums text-muted">{c.sortOrder}</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{c.name}</span> <span className="text-[12.5px] text-muted">· {c.group ?? "—"} · {c.items.length} dishes</span>
            </span>
            {!c.isActive ? <Badge tone="red">Hidden</Badge> : null}
            <Button size="sm" variant="ghost" onClick={() => setEdit(c)}>
              <Pencil className="size-3.5" />
            </Button>
            {c.items.length === 0 ? (
              <ActionButton action={deleteCategoryAction} fields={{ id: c.id }} confirm={`Delete ${c.name}?`} variant="ghost">
                <Trash2 className="size-3.5" />
              </ActionButton>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
