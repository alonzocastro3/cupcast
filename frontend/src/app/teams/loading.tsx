import { TeamCardSkeleton } from "@/components/ui/LoadingSkeleton";

function Bone({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-gray-800 ${className ?? ""}`} aria-hidden="true" />;
}

export default function TeamsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10" aria-hidden="true">
      <div className="mb-8 space-y-2">
        <Bone className="h-8 w-32" />
        <Bone className="h-4 w-48" />
      </div>

      {/* Group A */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <Bone className="h-4 w-16" />
          <div className="flex-1 h-px bg-gray-800" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <TeamCardSkeleton key={i} />
          ))}
        </div>
      </div>

      {/* Group B */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <Bone className="h-4 w-16" />
          <div className="flex-1 h-px bg-gray-800" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <TeamCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
