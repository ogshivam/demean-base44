import { Check, ChevronsUpDown, MapPin } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSwitchCareSpace } from "@/lib/useSwitchCareSpace";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";

/**
 * The patient's own switcher, shown only when the account belongs to more than
 * one care space. Large touch targets, plain words, no technical detail — and
 * it stays out of the way entirely for the ordinary single-space patient.
 */
export default function PatientSpaceSwitcher({ spaces = [], to = "/patient/today" }) {
  const { t } = useLanguage();
  const switchTo = useSwitchCareSpace(to);
  if (spaces.length <= 1) return null;

  const current = spaces.find((space) => space.active) || spaces[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex min-h-[3rem] items-center gap-2 rounded-full border border-border bg-card px-4 text-base font-medium text-foreground transition-colors hover:border-primary/40"
        >
          <MapPin className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.8} />
          <span className="max-w-[9rem] truncate">{current?.name || t("myPlace")}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={2} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-sm text-muted-foreground">{t("yourPlaces")}</DropdownMenuLabel>
        {spaces.map((space) => (
          <DropdownMenuItem
            key={space.id}
            disabled={space.active || switchTo.isPending}
            onSelect={() => !space.active && switchTo.mutate(space.id)}
            className="min-h-[3.25rem] gap-3 text-base"
          >
            <Check
              className={cn("h-5 w-5 shrink-0", space.active ? "opacity-100" : "opacity-0")}
              strokeWidth={2.4}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{space.name}</span>
              {space.patient_name ? (
                <span className="block truncate text-sm text-muted-foreground">{t("forPerson", { name: space.patient_name })}</span>
              ) : null}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}