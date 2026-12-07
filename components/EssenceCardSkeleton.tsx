export function EssenceCardSkeleton() {
  return (
    <div className="panel animate-pulse overflow-hidden">
      <div className="h-1 w-full bg-white/[0.06]" />
      <div className="flex items-start justify-between gap-4 p-6">
        <div className="space-y-3">
          <div className="h-4 w-24 rounded-full bg-white/[0.06]" />
          <div className="h-7 w-56 rounded-lg bg-white/[0.06]" />
          <div className="h-3 w-40 rounded bg-white/[0.04]" />
        </div>
        <div className="flex gap-1.5">
          <div className="h-5 w-20 rounded-md bg-white/[0.06]" />
          <div className="h-5 w-16 rounded-md bg-white/[0.06]" />
        </div>
      </div>
      <div className="border-t border-white/[0.06] px-6 py-5">
        <div className="mb-3 h-3 w-24 rounded bg-white/[0.05]" />
        <div className="space-y-2">
          <div className="h-4 w-full rounded bg-white/[0.05]" />
          <div className="h-4 w-5/6 rounded bg-white/[0.05]" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 border-t border-white/[0.06] p-6 md:grid-cols-2">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-white/[0.05]" />
          <div className="h-4 w-full rounded bg-white/[0.04]" />
          <div className="h-4 w-4/5 rounded bg-white/[0.04]" />
        </div>
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-white/[0.05]" />
          <div className="h-4 w-full rounded bg-white/[0.04]" />
          <div className="h-4 w-4/5 rounded bg-white/[0.04]" />
        </div>
      </div>
    </div>
  );
}
