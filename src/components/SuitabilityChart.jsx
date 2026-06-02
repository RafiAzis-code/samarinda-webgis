import { memo, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Cell,
} from "recharts";

const CLASS_INFO = {
  4: { order: 1, color: "#00c853" },
  3: { order: 2, color: "#69f0ae" },
  2: { order: 3, color: "#ffab00" },
  1: { order: 4, color: "#ff1744" },
};

function SuitabilityChart({ activeClasses = [], statsData = [] }) {
  const visualData = useMemo(() => {
    return statsData
      .filter((item) => activeClasses.includes(Number(item.kelas)))
      .map((item) => ({
        ...item,
        value: Number(item.value || 0),
        color: CLASS_INFO[item.kelas]?.color || "#999",
        order: CLASS_INFO[item.kelas]?.order || 99,
      }))
      .sort((a, b) => a.order - b.order)
      .map((item) => ({
        ...item,
        displayValue: item.value > 0 && item.value < 500 ? 500 : item.value,
      }));
  }, [activeClasses, statsData]);

  return (
    <div className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-lg shadow-black/10">
      <h2 className="mb-4 text-lg font-semibold">Statistik Luas</h2>

      <div className="h-[260px] min-h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
          <BarChart
            data={visualData}
            layout="vertical"
            margin={{ top: 10, right: 20, left: 20, bottom: 10 }}
          >
            <XAxis type="number" hide />

            <YAxis
              dataKey="name"
              type="category"
              width={115}
              tick={{ fill: "#d4d4d8", fontSize: 11 }}
            />

            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.04)" }}
              formatter={(value, name, props) =>
                `${Number(props.payload.value).toFixed(2)} ha`
              }
              contentStyle={{
                background: "#18181b",
                border: "1px solid #3f3f46",
                borderRadius: "12px",
                color: "#fff",
              }}
              labelStyle={{ color: "#fff" }}
            />

            <Bar dataKey="displayValue" radius={[0, 8, 8, 0]}>
              {visualData.map((entry) => (
                <Cell key={`${entry.kelas}-${entry.name}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-3 text-xs text-zinc-500">
        *Batang kecil ditampilkan minimal agar kelas dengan luas sangat kecil tetap terlihat.
      </p>
    </div>
  );
}

export default memo(SuitabilityChart);
