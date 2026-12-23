import { MapPin, Phone } from "lucide-react";
import { trackCallLead } from "@/lib/google-ads";

/** One person the patient may call, at a size that is easy to see and tap. */
export default function HelpContactCard({ contact, callLabel }) {
  const dial = `tel:${String(contact.phone).replace(/[^0-9+]/g, "")}`;
  return (
    <li className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <p className="font-display text-2xl leading-snug text-foreground">{contact.name}</p>
      {contact.relation ? <p className="mt-1 text-lg text-muted-foreground">{contact.relation}</p> : null}
      {contact.note ? <p className="mt-3 text-lg leading-relaxed text-foreground">{contact.note}</p> : null}

      <a
        href={dial}
        onClick={trackCallLead}
        className="mt-5 flex min-h-[4.5rem] items-center justify-center gap-3 rounded-2xl bg-accent px-6 text-xl font-semibold text-accent-foreground"
      >
        <Phone className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
        <span>
          {callLabel} {contact.phone}
        </span>
      </a>
    </li>
  );
}

/** The reviewed home address, with the date it was last checked. */
export function HomeAddressCard({ address, reviewedLabel, emptyLabel }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-6 shadow-soft">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-primary">
          <MapPin className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        {reviewedLabel ? <p className="text-base text-muted-foreground">{reviewedLabel}</p> : null}
      </div>
      {address ? (
        <p className="mt-4 whitespace-pre-line text-2xl leading-relaxed text-foreground">{address}</p>
      ) : (
        <p className="mt-4 text-xl leading-relaxed text-muted-foreground">{emptyLabel}</p>
      )}
    </section>
  );
}