import { useState } from "react";
import { Check, Repeat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateShort } from "@/lib/datetime";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";

const STATUS_STYLE = {
  requested: "bg-warm/25 text-warm-foreground",
  accepted: "bg-accent/15 text-accent-foreground",
  declined: "bg-destructive/10 text-destructive",
  done: "bg-primary/10 text-primary",
};

// Locale key names, not English: every caller renders them with t().
const STATUS_LABEL = { requested: "waitingForAReply", accepted: "inProgress", declined: "declined", done: "done" };

/** One caring task asked of one family member. */
export default function ResponsibilityCard({ item, myMemberId, members, onAccept, onDecline, onComplete, onHandOff }) {
  const { t } = useLanguage();
  const [handOffTo, setHandOffTo] = useState("");
  const mine = item.assigned_member_id === myMemberId;
  const otherMembers = (members || []).filter((member) => member.id !== myMemberId);

  return (
    <div className="rounded-2xl border border-border/70 bg-card px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-foreground">{item.title}</p>
          {item.detail ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p> : null}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", STATUS_STYLE[item.status])}>
              {STATUS_LABEL[item.status] ? t(STATUS_LABEL[item.status]) : item.status}
            </span>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
              {t("askedOf", { name: item.assigned_name })}
            </span>
            {item.due_date ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                {t("byDate", { date: formatDateShort(item.due_date) })}
              </span>
            ) : null}
            {item.requested_by_name ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                {t("askedBy", { name: item.requested_by_name })}
              </span>
            ) : null}
          </div>
          {item.handoff_at ? (
            <p className="mt-2 text-[11px] text-muted-foreground">{t("handedOff")}{item.handoff_note ? `: ${item.handoff_note}` : "."}</p>
          ) : null}
          {item.completion_note ? <p className="mt-2 text-[11px] text-muted-foreground">{t("noteLabel")}: {item.completion_note}</p> : null}
        </div>
      </div>

      {mine && item.status === "requested" ? (
        <div className="mt-3 flex gap-2">
          <Button size="sm" className="rounded-full" onClick={onAccept}>
            <Check className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} />
            {t("accept")}
          </Button>
          <Button size="sm" variant="outline" className="rounded-full" onClick={onDecline}>
            <X className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} />
            {t("decline")}
          </Button>
        </div>
      ) : null}

      {mine && item.status === "accepted" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" className="rounded-full" onClick={onComplete}>
            <Check className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} />
            {t("markDone")}
          </Button>
          {otherMembers.length ? (
            <div className="flex items-center gap-1.5">
              <Select value={handOffTo} onValueChange={setHandOffTo}>
                <SelectTrigger className="h-8 w-40 rounded-full text-xs">
                  <SelectValue placeholder={t("handOffTo")} />
                </SelectTrigger>
                <SelectContent>
                  {otherMembers.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={!handOffTo}
                onClick={() => onHandOff(handOffTo)}
              >
                <Repeat className="mr-1.5 h-3.5 w-3.5" strokeWidth={2} />
            {t("handOff")}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
