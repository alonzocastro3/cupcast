import React from "react";

function Bone({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={`animate-pulse rounded bg-gray-800 ${className ?? ""}`}
      style={style}
      aria-hidden="true"
    />
  );
}

export function TeamCardSkeleton() {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 p-5 space-y-4">
      <div className="flex items-start justify-between">
        <div className="space-y-2 flex-1 mr-3">
          <Bone className="h-5 w-28" />
          <Bone className="h-3.5 w-20" />
        </div>
        <Bone className="h-7 w-10 rounded-md flex-shrink-0" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Bone className="h-14 rounded-lg" />
        <Bone className="h-14 rounded-lg" />
      </div>
      <div className="flex gap-3 pt-2 border-t border-gray-800">
        <Bone className="h-3.5 w-8" />
        <Bone className="h-3.5 w-8" />
        <Bone className="h-3.5 w-8" />
      </div>
    </div>
  );
}

export function MatchCardSkeleton() {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 p-5 space-y-4">
      {/* Stage + badge */}
      <div className="flex items-center justify-between">
        <Bone className="h-3.5 w-20" />
        <Bone className="h-5 w-16 rounded-full" />
      </div>
      {/* Teams + score */}
      <div className="flex items-center gap-4">
        <div className="flex-1 space-y-1.5 text-right">
          <Bone className="h-4 w-full" />
          <Bone className="h-3 w-8 ml-auto" />
        </div>
        <Bone className="h-5 w-8 flex-shrink-0 rounded" />
        <div className="flex-1 space-y-1.5">
          <Bone className="h-4 w-full" />
          <Bone className="h-3 w-8" />
        </div>
      </div>
      {/* Kickoff */}
      <div className="flex justify-between pt-2 border-t border-gray-800">
        <Bone className="h-3 w-20" />
        <Bone className="h-3 w-16" />
      </div>
    </div>
  );
}

export function ForecastRowSkeleton() {
  return (
    <div className="flex items-center gap-4 py-3.5 border-b border-gray-800/50 last:border-0">
      <Bone className="h-3.5 flex-shrink-0" style={{ width: 20 }} />
      <div className="flex-1 flex items-center gap-2.5">
        <Bone className="h-6 w-10 rounded flex-shrink-0" />
        <Bone className="h-4 w-24" />
      </div>
      <Bone className="h-4 w-16 hidden sm:block" />
      <div className="hidden md:block space-y-1 flex-shrink-0" style={{ width: 72 }}>
        <Bone className="h-3 w-10" />
        <Bone className="h-1.5 w-full rounded-full" />
      </div>
      <div className="hidden sm:block space-y-1 flex-shrink-0" style={{ width: 72 }}>
        <Bone className="h-3 w-10" />
        <Bone className="h-1.5 w-full rounded-full" />
      </div>
      <div className="space-y-1 flex-shrink-0" style={{ width: 72 }}>
        <Bone className="h-3 w-10" />
        <Bone className="h-1.5 w-full rounded-full" />
      </div>
    </div>
  );
}

export function GridSkeleton({
  count = 6,
  Card,
}: {
  count?: number;
  Card: () => React.ReactElement;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} />
      ))}
    </div>
  );
}
