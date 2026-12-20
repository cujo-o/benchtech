export default function SellerLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-24 w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        <div className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        <div className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
        <div className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
      </div>
      <div className="h-80 w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800" />
    </div>
  )
}
