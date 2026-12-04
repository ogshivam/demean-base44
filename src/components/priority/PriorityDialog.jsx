import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { savePriority } from "@/lib/fns/priority";

const blank = {
  title: "",
  detail: "",
  level: "normal",
  status: "open",
  due_date: "",
  owner_member_id: "",
};

const LEVELS = [
  { value: "low", label: "Whenever there is time" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "Needs attention" },
  { value: "urgent", label: "Today, if possible" },
];

/** One item on the caregiver's own board — a working list, never a clinical note. */
export default function PriorityDialog({ open, onOpenChange, item = null, owners = [] }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(
      item
        ? {
            title: item.title || "",
            detail: item.detail || "",
            level: item.level || "normal",
            status: item.status || "open",
            due_date: item.due_date || "",
            owner_member_id: item.owner_member_id || "",
          }
        : blank,
    );
  }, [open, item]);

  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));

  const mutation = useMutation({
    mutationFn: () =>
      savePriority({
        data: {
          ...(item ? { id: item.id } : {}),
          title: form.title.trim(),
          detail: form.detail.trim(),
          level: form.level,
          status: form.status,
          due_date: form.due_date,
          owner_member_id: form.owner_member_id,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["priority"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["briefing"] });
      toast.success(item ? "Item updated" : "Added to the board");
      onOpenChange(false);
    },
    onError: (err) => setError(err?.message || "That could not be saved."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? "Edit this item" : "Add to the board"}</DialogTitle>
          <DialogDescription>
            Something a caregiver wants to keep in view. This is a working list, not a medical record.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="priority-title">What needs doing</Label>
            <Input
              id="priority-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder="Order the new glasses"
              maxLength={140}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="priority-detail">Detail (optional)</Label>
            <Textarea
              id="priority-detail"
              value={form.detail}
              onChange={(event) => set("detail")(event.target.value)}
              rows={3}
              maxLength={600}
              placeholder="Anything the next person needs to know"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>How soon</Label>
              <Select value={form.level} onValueChange={set("level")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEVELS.map((level) => (
                    <SelectItem key={level.value} value={level.value}>
                      {level.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="priority-due">Date (optional)</Label>
              <Input
                id="priority-due"
                type="date"
                value={form.due_date}
                onChange={(event) => set("due_date")(event.target.value)}
              />
            </div>
          </div>

          {owners.length ? (
            <div className="space-y-1.5">
              <Label>Who is looking after it</Label>
              <Select value={form.owner_member_id || "none"} onValueChange={(value) => set("owner_member_id")(value === "none" ? "" : value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Anyone" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Anyone</SelectItem>
                  {owners.map((owner) => (
                    <SelectItem key={owner.id} value={owner.id}>
                      {owner.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={!form.title.trim() || mutation.isPending}>
            {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {item ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}