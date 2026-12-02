import { RESOURCES } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/**
 * Resource-level permissions: a person is granted specific actions on specific
 * things — never a blanket "editor" role.
 */
export default function GrantEditor({ value, onChange, disabled = false }) {
  const toggle = (resource, action) => {
    if (disabled) return;
    const current = value[resource] || [];
    const next = current.includes(action) ? current.filter((item) => item !== action) : [...current, action];
    onChange({ ...value, [resource]: next });
  };

  return (
    <div className="space-y-4">
      {Object.entries(RESOURCES).map(([key, resource]) => (
        <div key={key} className="grid gap-2 sm:grid-cols-[9rem_1fr] sm:items-start sm:gap-4">
          <div>
            <p className="text-sm font-medium text-foreground">{resource.label}</p>
            <p className="text-[11px] leading-snug text-muted-foreground">{resource.description}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(resource.actions).map(([action, label]) => {
              const active = (value[key] || []).includes(action);
              return (
                <button
                  key={action}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggle(key, action)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs transition-colors",
                    active
                      ? "border-primary/40 bg-primary/10 font-medium text-primary"
                      : "border-border text-muted-foreground hover:text-foreground",
                    disabled && "cursor-default opacity-60",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}