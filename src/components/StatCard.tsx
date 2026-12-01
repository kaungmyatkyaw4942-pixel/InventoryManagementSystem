interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  accent?: 'red' | 'black';
}

export function StatCard({ label, value, subtext, accent = 'red' }: StatCardProps) {
  return (
    <div className="rounded-xl border-2 border-zinc-950 bg-yellow-50 p-4 shadow-[4px_4px_0px_0px_#09090b]">
      <p className="text-xs font-bold uppercase tracking-wider text-red-700">{label}</p>
      <p
        className={`mt-1 text-2xl font-extrabold ${
          accent === 'red' ? 'text-red-700' : 'text-zinc-950'
        }`}
      >
        {value}
      </p>
      {subtext ? <p className="mt-1 text-xs font-medium text-zinc-800">{subtext}</p> : null}
    </div>
  );
}
