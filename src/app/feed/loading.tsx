export default function FeedLoading() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-3 sm:p-5 lg:p-6">
      <div className="max-w-[1440px] mx-auto space-y-4 animate-pulse">
        <div className="h-14 w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        <div className="h-28 sm:h-44 w-full rounded-2xl sm:rounded-3xl bg-slate-200/80 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-9 w-24 shrink-0 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
            />
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-60 sm:h-68 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
            />
          ))}
        </div>
      </div>
    </div>
  )
}
