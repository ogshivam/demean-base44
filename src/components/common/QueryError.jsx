export default function QueryError({ retry, message = "This could not be loaded. Please try again." }) {
  return <div role="alert" className="rounded-2xl border border-border bg-card p-6"><p>{message}</p><button type="button" className="mt-4 rounded-xl border border-border px-4 py-2" onClick={retry}>Try again</button></div>;
}
