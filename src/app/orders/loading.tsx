export default function OrdersLoading() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-3.5 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-4 animate-pulse">
        <div className="h-16 w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
          />
        ))}
      </div>
    </div>
  )
}
