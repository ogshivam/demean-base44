import { useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Mic, ShieldOff } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import GrantEditor from "@/components/access/GrantEditor";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { initials } from "@/lib/datetime";
import { compressImage } from "@/lib/imageCompression";
import { setMemberPhoto, setMemberVoice, updateMemberGrants } from "@/lib/fns/access";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

const toValue = (grants) => {
  const map = {};
  (grants || []).forEach((grant) => {
    map[grant.resource_type] = grant.allowed_actions || [];
  });
  return map;
};

const ROLE_LABEL = { owner: "Owner", caregiver: "Caregiver", contributor: "Contributor", patient: "Patient" };

/** One member of the care space, with their exact permissions. */
export default function MemberCard({ member, isOwner, onRevoke }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const fileInput = useRef(null);
  const voiceInput = useRef(null);
  const initial = useMemo(() => toValue(member.grants), [member.grants]);
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const editable = isOwner && member.role === "caregiver" && member.status === "active";
  const canSetPhoto = isOwner && member.role !== "patient";
  const dirty = JSON.stringify(value) !== JSON.stringify(initial);

  const save = useMutation({
    mutationFn: () =>
      updateMemberGrants({
        data: {
          member_id: member.id,
          grants: Object.entries(value)
            .filter(([, actions]) => actions.length)
            .map(([resource_type, allowed_actions]) => ({ resource_type, allowed_actions })),
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["bootstrap"] });
      toast.success("Access updated");
      setOpen(false);
    },
    onError: (error) => toast.error(error?.message || "That could not be saved."),
  });

  const photo = useMutation({
    mutationFn: (file_uri) => setMemberPhoto({ data: { member_id: member.id, file_uri } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["circle"] });
      toast.success("Photograph saved");
    },
    onError: (error) => toast.error(error?.message || "That photograph could not be saved."),
  });

  const voice = useMutation({
    mutationFn: (file_uri) => setMemberVoice({ data: { member_id: member.id, file_uri } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["circle"] });
      toast.success("Voice note saved");
    },
    onError: (error) => toast.error(error?.message || "That voice note could not be saved."),
  });

  const handleVoice = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      await voice.mutateAsync(file_uri);
    } catch (error) {
      toast.error(error?.message || "That voice note could not be uploaded.");
    } finally {
      if (voiceInput.current) voiceInput.current.value = "";
    }
  };

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImage(file);
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: compressed });
      await photo.mutateAsync(file_uri);
    } catch (error) {
      toast.error(error?.message || "That photograph could not be uploaded.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <div className="rounded-2xl border border-border/70 bg-card">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <button
          type="button"
          onClick={canSetPhoto ? () => fileInput.current?.click() : undefined}
          disabled={!canSetPhoto || uploading || photo.isPending}
          aria-label={canSetPhoto ? (member.photo_url ? "Replace photograph" : "Add a photograph") : undefined}
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-xs font-semibold text-foreground",
            canSetPhoto && "ring-1 ring-inset ring-transparent transition hover:ring-primary/40",
          )}
        >
          {uploading || photo.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : member.photo_url ? (
            <Image src={member.photo_url} alt="" className="h-full w-full object-cover" />
          ) : (
            initials(member.full_name)
          )}
        </button>
        {canSetPhoto ? (
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        ) : null}

        {canSetPhoto ? (
          <>
            <input ref={voiceInput} type="file" accept="audio/*" className="hidden" onChange={handleVoice} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
              onClick={() => voiceInput.current?.click()}
              disabled={voice.isPending}
              aria-label={member.voice_url ? "Replace voice note" : "Add a voice note"}
            >
              {voice.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mic className="h-4 w-4" strokeWidth={1.8} />
              )}
            </Button>
          </>
        ) : null}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{member.full_name}</p>
          <p className="truncate text-xs text-muted-foreground">{member.email || "No email on record"}</p>
        </div>
        <span
          className={cn(
            "rounded-full px-2.5 py-1 text-[11px] font-medium",
            member.role === "owner" && "bg-primary/10 text-primary",
            member.role === "caregiver" && "bg-secondary text-muted-foreground",
            member.role === "contributor" && "bg-warm/25 text-warm-foreground",
            member.role === "patient" && "bg-accent/15 text-accent-foreground",
          )}
        >
          {ROLE_LABEL[member.role] || member.role}
        </span>
        {member.status === "pending" ? (
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground">{t("notSignedInYet")}</span>
        ) : null}
        {member.status === "revoked" ? <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive">{t("accessRevoked")}</span> : null}
        {editable ? (
          <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => setOpen((current) => !current)}>
            Permissions
            <ChevronDown className={cn("ml-1 h-3.5 w-3.5 transition-transform", open && "rotate-180")} strokeWidth={2} />
          </Button>
        ) : null}
      </div>

      {open && editable ? (
        <div className="space-y-5 border-t border-border/70 px-5 py-5">
          <GrantEditor value={value} onChange={setValue} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full text-xs text-destructive hover:bg-destructive/10"
              onClick={() => onRevoke(member)}
            >
              <ShieldOff className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.8} />
              {t("removeAccess")}
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => { setValue(initial); setOpen(false); }}>
                Discard
              </Button>
              <Button size="sm" className="rounded-full px-4 text-xs" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
                {save.isPending ? "Saving…" : "Save access"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
