import { MatchCardSkeleton } from "@/components/ui/LoadingSkeleton";

function Bone({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-gray-800 ${className ?? ""}`} aria-hidden="true" />;
}

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-20" aria-hidden="true">
      {/* Hero skeleton */}
      <div className="text-center pt-10 pb-6 flex flex-col items-center gap-4">
        <Bone className="h-6 w-48 rounded-full" />
        <Bone className="h-16 w-64 sm:w-80" />
        <Bone className="h-4 w-full max-w-md" />
        <Bone className="h-4 w-72" />
        <div className="flex gap-3 mt-2">
          <Bone className="h-10 w-32 rounded-lg" />
          <Bone className="h-10 w-32 rounded-lg" />
        </div>
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-3 gap-4 sm:gap-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-gray-800 bg-gray-900 px-4 py-6 text-center space-y-2">
            <Bone className="h-8 w-12 mx-auto" />
            <Bone className="h-4 w-16 mx-auto" />
          </div>
        ))}
      </div>

      {/* Upcoming matches */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Bone className="h-6 w-40" />
          <Bone className="h-4 w-16" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <MatchCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
