/**
 * An administrative list that is a table where there is room and a record card
 * where there is not.
 *
 * The admin console's lists — accounts, activity — are three and four columns
 * wide. On a phone a table either scrolls sideways, which hides the column
 * that matters, or squeezes an email address to nothing. Neither is
 * acceptable for a console someone opens because something is wrong.
 *
 * The swap happens at 840px, the project's `large` range: the first width at
 * which a table has room for its columns. It is done in CSS rather than with
 * `useViewport` on purpose — the markup is rendered twice, which for a list of
 * administrators is cheaper than an admin on a laptop watching a column of
 * cards turn into a table one paint after the page appears.
 *
 * Each column gives `header` (shown as the table head and as the card's own
 * label) and `cell(row)`. The first column is the record's identity: on a card
 * it is the heading, with no label of its own.
 */
export default function RecordTable({ columns, rows, rowKey, empty }) {
  if (!rows.length) return empty ?? null;

  const [identity, ...rest] = columns;

  return (
    <>
      <ul className="space-y-3 min-[840px]:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-2xl border border-border/70 bg-card p-4">
            <div className="min-w-0">{identity.cell(row)}</div>
            <dl className="mt-3 space-y-2 border-t border-border/60 pt-3 text-sm">
              {rest.map((column) => (
                <div key={column.header} className="flex items-baseline justify-between gap-3">
                  <dt className="shrink-0 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    {column.header}
                  </dt>
                  <dd className="min-w-0 text-right">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-hidden rounded-2xl border border-border/70 bg-card min-[840px]:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-secondary/60 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            <tr>
              {columns.map((column) => (
                <th key={column.header} className={`px-5 py-3 font-medium ${column.align === "right" ? "text-right" : ""}`}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((column) => (
                  <td key={column.header} className={`px-5 py-3.5 align-top ${column.align === "right" ? "text-right" : ""}`}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
