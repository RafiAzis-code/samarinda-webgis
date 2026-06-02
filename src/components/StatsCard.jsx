import { memo } from "react";
import { motion } from "framer-motion";

function StatsCard({ title, value, subtitle }) {
  return (
    <motion.div
      whileHover={{ scale: 1.03 }}
      transition={{ duration: 0.2 }}
      className="min-h-[118px] rounded-3xl border border-white/10 bg-white/5 p-5 shadow-lg shadow-black/10"
    >
      <p className="mb-2 text-sm font-medium text-zinc-400">{title}</p>

      <h2 className="break-words text-3xl font-bold leading-tight text-emerald-400">
        {value}
      </h2>

      {subtitle && <p className="mt-2 text-xs text-zinc-500">{subtitle}</p>}
    </motion.div>
  );
}

export default memo(StatsCard);
