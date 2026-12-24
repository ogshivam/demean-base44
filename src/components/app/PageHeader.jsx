import { cn } from "@/lib/utils";

/**
 * The quiet heading used across the caregiver and admin surfaces.
 *
 * `actions` used to be `shrink-0` inside a flex row at every width, so two
 * buttons squeezed the title to a few characters on a 360px phone. Below `sm`
 * the header is a column and the actions wrap onto their own line at full
 * width - a caregiver standing up gets thumb-sized buttons instead of a
 * crushed title. From `sm` up the old single-row shape is unchanged.
 */
export default function PageHeader({ title, description, actions, className }) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="font-display text-2xl leading-tight tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 [&>*]:min-h-11 sm:shrink-0 sm:flex-nowrap">{actions}</div>
      ) : null}
    </div>
  );
}
