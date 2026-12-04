import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Users } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchCareSpace } from "@/lib/fns/access";
import { clearOfflineCopies } from "@/lib/useOfflineCopy";
import { cn } from "@/lib/utils";

/**
 * Which care space is open. With one membership this is a quiet label; with
 * several it becomes a switcher. The choice is stored on the account and
 * re-checked on the server, and every cached screen is discarded on switching
 * so nothing from the previous care space can appear in the new one.
 */
export default function SpaceSwitcher({ membership, spaces = [] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const switchTo = useMutation({
    mutationFn: (careSpaceId) => switchCareSpace({ data: { care_space_id: careSpaceId } }),
    onSuccess: () => {
      queryClient.clear();
      clearOfflineCopies();
      navigate({ to: "/caregiver/dashboard", replace: true });
      toast.success("Care space changed");
    },
    onError: (error) => toast.error(error?.message || "That care space could not be opened."),
  });

  const current = spaces.find((space) => space.active);
  const name = current?.name || membership?.space?.name || "Care space";
  const patientName = current?.patient_name || membership?.patient?.preferred_name;

  const card = (content) => (
    <div className="mx-3 rounded-2xl bg-card px-4 py-3 text-left ring-1 ring-inset ring-border/70">{content}</div>
  );

  const label = (
    <>
      <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Care space</p>
      <p className="mt-1.5 truncate font-display text-lg leading-tight text-foreground">{name}</p>
      {patientName ? <p className="mt-0.5 truncate text-xs text-muted-foreground">for {patientName}</p> : null}
    </>
  );

  if (spaces.length <= 1) return card(label);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="mx-3 block w-[calc(100%-1.5rem)] rounded-2xl bg-card px-4 py-3 text-left ring-1 ring-inset ring-border/70 transition-colors hover:ring-primary/40">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">{label}</span>
            <ChevronsUpDown className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={2} />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Your care spaces
        </DropdownMenuLabel>
        {spaces.map((space) => (
          <DropdownMenuItem
            key={space.id}
            disabled={space.active || switchTo.isPending}
            onSelect={() => !space.active && switchTo.mutate(space.id)}
            className="gap-2"
          >
            <Check className={cn("h-3.5 w-3.5 shrink-0", space.active ? "opacity-100" : "opacity-0")} strokeWidth={2.4} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{space.name}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {space.patient_name ? `for ${space.patient_name}` : space.role}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/onboarding" className="gap-2 text-muted-foreground">
            <Users className="h-3.5 w-3.5" strokeWidth={2} />
            Set up another care space
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}