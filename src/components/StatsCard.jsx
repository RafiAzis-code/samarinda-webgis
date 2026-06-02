import { motion } from "framer-motion";

export default function StatsCard({ title, value }) {
  return (
    <motion.div
      whileHover={{ scale: 1.04 }}
      transition={{ duration: 0.25 }}
      className="bg-white/5 border border-white/10 rounded-3xl p-5"
    >
      <p className="text-zinc-400 text-sm mb-2">{title}</p>

      <h2 className="text-3xl font-bold text-emerald-400">{value}</h2>
    </motion.div>
  );
}