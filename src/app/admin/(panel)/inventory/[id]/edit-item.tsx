"use client";

import { Pencil } from "lucide-react";
import { Dialog } from "@/components/forms";
import { Button } from "@/components/ui";
import { ItemForm, type InvItem } from "../inventory-client";

export function EditItem({ item, suppliers, categories }: { item: InvItem; suppliers: { id: string; name: string; phone: string | null; notes: string | null }[]; categories: string[] }) {
  return (
    <Dialog title={`Edit ${item.name}`} wide trigger={(open) => <Button variant="secondary" onClick={open}><Pencil className="size-4" /> Edit</Button>}>
      {(close) => <ItemForm item={item} suppliers={suppliers} categories={categories} onDone={close} />}
    </Dialog>
  );
}
