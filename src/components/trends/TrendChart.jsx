import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLanguage } from "@/lib/language";

const SERIES = [
  { key: "routines", label: "routinesMarkedDone", color: "hsl(var(--chart-2))" },
  { key: "checkins", label: "dailyCheckIns", color: "hsl(var(--chart-1))" },
  { key: "chats", label: "chats", color: "hsl(var(--chart-4))" },
  { key: "memories", label: "memoriesAdded", color: "hsl(var(--chart-3))" },
];

/**
 * Eight weeks of the same three counts, side by side. Plain bars on purpose: no
 * target line, no rating, nothing that reads as a score.
 */
export default function TrendChart({ weeks }) {
  const { t } = useLanguage();
  const data = [...weeks].reverse().map((week) => ({
    week: week.chart_label,
    routines: week.routines,
    checkins: week.checkins,
    chats: week.chats,
    memories: week.memories,
  }));

  return (
    <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="week"
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "hsl(var(--secondary))" }}
              contentStyle={{
                borderRadius: 12,
                border: "1px solid hsl(var(--border))",
                background: "hsl(var(--card))",
                fontSize: 12,
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
            {SERIES.map((series) => (
              <Bar key={series.key} dataKey={series.key} name={t(series.label)} fill={series.color} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}