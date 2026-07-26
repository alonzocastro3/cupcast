function Bone({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-gray-800 ${className ?? ""}`} aria-hidden="true" />;
}

export default function MatchLoading() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10" aria-hidden="true">
      {/* Back link */}
      <Bone className="h-4 w-24 mb-8" />

      {/* Match header card */}
      <div className="rounded-2xl border border-gray-800 bg-gray-900 p-6 sm:p-8 mb-6">
        <div className="flex items-center justify-between mb-6">
          <Bone className="h-3.5 w-20" />
          <Bone className="h-6 w-20 rounded-full" />
        </div>
        <div className="flex items-center justify-center gap-8 mb-6">
          <div className="text-center flex-1 space-y-2">
            <Bone className="h-7 w-full" />
            <Bone className="h-3 w-8 mx-auto" />
          </div>
          <Bone className="h-8 w-8 flex-shrink-0 rounded" />
          <div className="text-center flex-1 space-y-2">
            <Bone className="h-7 w-full" />
            <Bone className="h-3 w-8 mx-auto" />
          </div>
        </div>
        <Bone className="h-3 w-40 mx-auto" />
      </div>

      {/* Prediction card */}
      <div className="rounded-2xl border border-gray-800 bg-gray-900 p-6 mb-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <Bone className="h-5 w-36" />
            <Bone className="h-3 w-10" />
          </div>
          <div className="text-right space-y-1.5">
            <Bone className="h-7 w-24 rounded-full" />
            <Bone className="h-3 w-20" />
          </div>
        </div>
        <div className="space-y-2.5">
          <div className="flex justify-between">
            <Bone className="h-3.5 w-16" />
            <Bone className="h-3.5 w-16" />
          </div>
          <Bone className="h-4 w-full rounded-full" />
          <div className="flex justify-between">
            <Bone className="h-3.5 w-10" />
            <Bone className="h-3.5 w-10" />
            <Bone className="h-3.5 w-10" />
          </div>
        </div>
        <Bone className="h-12 w-full rounded-lg" />
      </div>

      {/* Community / form card */}
      <div className="rounded-2xl border border-gray-800 bg-gray-900 p-6 space-y-4">
        <Bone className="h-5 w-48" />
        <div className="grid grid-cols-3 gap-2">
          <Bone className="h-10 rounded-lg" />
          <Bone className="h-10 rounded-lg" />
          <Bone className="h-10 rounded-lg" />
        </div>
        <Bone className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}
