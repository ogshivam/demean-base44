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
import { useLanguage } from "@/lib/language";

const blank = {
  title: "",
  detail: "",
  level: "normal",
  is_urgent: false,
  is_important: false,
  status: "open",
  due_date: "",
  owner_member_id: "",
};

/** One item on the caregiver's own board — a working list, never a clinical note. */
export default function PriorityDialog({ open, onOpenChange, item = null, owners = [] }) {
  const { t } = useLanguage();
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
            is_urgent: item.is_urgent === true,
            is_important: item.is_important === true,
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
          is_urgent: form.is_urgent,
          is_important: form.is_important,
          status: form.status,
          due_date: form.due_date,
          owner_member_id: form.owner_member_id,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["priority"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["briefing"] });
      toast.success(item ? t("itemUpdated") : t("addedToTheBoard"));
      onOpenChange(false);
    },
    onError: (err) => setError(err?.message || t("saveError")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? t("editThisItem") : t("addToTheBoard")}</DialogTitle>
          <DialogDescription>
            {t("somethingACaregiverWantsToKeep")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="priority-title">{t("whatNeedsDoing")}</Label>
            <Input
              id="priority-title"
              value={form.title}
              onChange={(event) => set("title")(event.target.value)}
              placeholder={t("orderTheNewGlasses")}
              maxLength={140}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="priority-detail">{t("detailOptional")}</Label>
            <Textarea
              id="priority-detail"
              value={form.detail}
              onChange={(event) => set("detail")(event.target.value)}
              rows={3}
              maxLength={600}
              placeholder={t("anythingTheNextPersonNeedsTo")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium leading-none">{t("placeItOnTheBoard")}</legend>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={form.is_urgent ? "default" : "outline"}
                  className="rounded-full"
                  aria-pressed={form.is_urgent}
                  onClick={() => set("is_urgent")(!form.is_urgent)}
                >
                  {t("urgentShort")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={form.is_important ? "default" : "outline"}
                  className="rounded-full"
                  aria-pressed={form.is_important}
                  onClick={() => set("is_important")(!form.is_important)}
                >
                  {t("important")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">{t("chooseEitherBothOrNeitherYou")}</p>
            </fieldset>
            <div className="space-y-1.5">
              <Label htmlFor="priority-due">{t("dateOptional")}</Label>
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
              <Label>{t("whoIsLookingAfterIt")}</Label>
              <Select value={form.owner_member_id || "none"} onValueChange={(value) => set("owner_member_id")(value === "none" ? "" : value)}>
                <SelectTrigger>
                  <SelectValue placeholder={t("anyone")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("anyone")}</SelectItem>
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
            {t("cancel")}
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
