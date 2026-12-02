const STEPS = [
  {
    label: "For the person you care for",
    title: "One calm screen",
    body: "A large, quiet Today view with the day’s reminders and a memory. No menus, no settings, nothing to manage.",
  },
  {
    label: "For you",
    title: "A place to keep it all",
    body: "Photographs, stories, names and places — gathered with dates and context, and searchable when you need them.",
  },
  {
    label: "For your family",
    title: "Only who you invite",
    body: "Each person gets exactly the access you grant, and you can take it away at any time. Every change is recorded.",
  },
];

/** Three restrained columns explaining who Demean is for. */
export default function HowItWorks() {
  return (
    <section className="border-t border-border/70 pt-14">
      <div className="grid gap-10 sm:grid-cols-3 sm:gap-8">
        {STEPS.map((step) => (
          <div key={step.label}>
            <p className="text-[10px] uppercase tracking-[0.22em] text-accent">{step.label}</p>
            <h3 className="mt-3 font-display text-2xl leading-tight text-foreground">{step.title}</h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}