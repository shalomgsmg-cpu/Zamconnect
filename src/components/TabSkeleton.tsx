import React from 'react';

export type SkeletonTab = 'home' | 'friends' | 'calls' | 'profile';

interface TabSkeletonProps {
  tab: SkeletonTab;
}

export const TabSkeleton: React.FC<TabSkeletonProps> = ({ tab }) => {
  if (tab === 'home') {
    return (
      <div
        className="min-h-dvh w-full pb-24 lg:pb-12"
        aria-busy="true"
        aria-label="Loading Home feed"
      >
        {/* Top Bar Skeleton */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-6 h-14 border-b border-white/10 bg-[#09090b]">
          <div className="h-6 w-28 rounded-lg fb-shimmer" />
          <div className="flex items-center gap-2">
            <div className="h-8 w-28 rounded-lg fb-shimmer" />
            <div className="h-8 w-8 rounded-full fb-shimmer" />
          </div>
        </div>

        <div className="w-full max-w-2xl mx-auto">
          {/* Stories Row Skeleton */}
          <div className="flex items-center gap-3 overflow-hidden px-3 sm:px-4 py-3.5 border-b border-white/10">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="w-20 h-32 rounded-2xl fb-shimmer shrink-0"
              />
            ))}
          </div>

          {/* Quick Post Composer Skeleton */}
          <div className="px-4 py-3.5 border-b border-white/10 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full fb-shimmer shrink-0" />
              <div className="h-11 flex-1 rounded-xl fb-shimmer" />
            </div>
            <div className="flex items-center justify-between pl-13">
              <div className="h-8 w-28 rounded-xl fb-shimmer" />
              <div className="h-8 w-24 rounded-xl fb-shimmer" />
            </div>
          </div>

          {/* Feed Post Cards Skeleton */}
          <div className="flex flex-col gap-4 sm:gap-5 sm:px-4 pt-4">
            {[0, 1, 2].map((card) => (
              <div
                key={card}
                className="sm:rounded-2xl border-y sm:border border-white/10 bg-[#141417] p-4 flex flex-col gap-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full fb-shimmer shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="h-3.5 w-36 rounded-md fb-shimmer" />
                    <div className="h-2.5 w-24 rounded-md fb-shimmer" />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="h-3 w-11/12 rounded-md fb-shimmer" />
                  <div className="h-3 w-3/4 rounded-md fb-shimmer" />
                </div>
                <div className="h-56 w-full rounded-xl fb-shimmer" />
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="h-9 rounded-lg fb-shimmer" />
                  <div className="h-9 rounded-lg fb-shimmer" />
                  <div className="h-9 rounded-lg fb-shimmer" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'friends') {
    return (
      <div
        className="min-h-dvh w-full max-w-2xl mx-auto pb-24 lg:pb-12"
        aria-busy="true"
        aria-label="Loading Friends"
      >
        <div className="sticky top-0 z-20 px-4 h-14 border-b border-white/10 bg-[#09090b] flex items-center justify-between">
          <div className="h-6 w-28 rounded-lg fb-shimmer" />
          <div className="h-8 w-8 rounded-full fb-shimmer" />
        </div>

        <div className="p-4 flex flex-col gap-4">
          <div className="h-11 w-full rounded-xl fb-shimmer" />
          <div className="grid grid-cols-3 gap-2">
            <div className="h-9 rounded-xl fb-shimmer" />
            <div className="h-9 rounded-xl fb-shimmer" />
            <div className="h-9 rounded-xl fb-shimmer" />
          </div>

          <div className="flex flex-col gap-3 mt-1">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="rounded-2xl border border-white/10 bg-[#141417] p-3.5 flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-full fb-shimmer shrink-0" />
                <div className="flex-1 flex flex-col gap-2">
                  <div className="h-3.5 w-36 rounded-md fb-shimmer" />
                  <div className="h-2.5 w-24 rounded-md fb-shimmer" />
                </div>
                <div className="h-9 w-24 rounded-xl fb-shimmer shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'calls') {
    return (
      <div
        className="min-h-dvh w-full max-w-2xl mx-auto pb-24 lg:pb-12"
        aria-busy="true"
        aria-label="Loading Calls"
      >
        <div className="sticky top-0 z-20 px-4 h-14 border-b border-white/10 bg-[#09090b] flex items-center justify-between">
          <div className="h-6 w-24 rounded-lg fb-shimmer" />
          <div className="h-8 w-16 rounded-lg fb-shimmer" />
        </div>

        <div className="p-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            <div className="h-10 rounded-xl fb-shimmer" />
            <div className="h-10 rounded-xl fb-shimmer" />
          </div>

          <div className="flex flex-col gap-2.5">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div
                key={row}
                className="rounded-2xl border border-white/10 bg-[#141417] p-3.5 flex items-center gap-3"
              >
                <div className="w-11 h-11 rounded-full fb-shimmer shrink-0" />
                <div className="flex-1 flex flex-col gap-2">
                  <div className="h-3.5 w-32 rounded-md fb-shimmer" />
                  <div className="h-2.5 w-28 rounded-md fb-shimmer" />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-9 h-9 rounded-full fb-shimmer" />
                  <div className="w-9 h-9 rounded-full fb-shimmer" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Profile skeleton
  return (
    <div
      className="min-h-dvh w-full max-w-2xl mx-auto pb-24 lg:pb-12"
      aria-busy="true"
      aria-label="Loading Profile"
    >
      <div className="sticky top-0 z-20 px-4 h-14 border-b border-white/10 bg-[#09090b] flex items-center justify-between">
        <div className="h-6 w-32 rounded-lg fb-shimmer" />
        <div className="h-8 w-8 rounded-full fb-shimmer" />
      </div>

      <div className="p-5 flex flex-col items-center gap-4 border-b border-white/10">
        <div className="w-24 h-24 rounded-full fb-shimmer" />
        <div className="flex flex-col items-center gap-2">
          <div className="h-5 w-40 rounded-md fb-shimmer" />
          <div className="h-3 w-24 rounded-md fb-shimmer" />
          <div className="h-3 w-56 rounded-md fb-shimmer mt-1" />
        </div>
        <div className="grid grid-cols-3 gap-4 w-full max-w-xs pt-1">
          <div className="h-12 rounded-xl fb-shimmer" />
          <div className="h-12 rounded-xl fb-shimmer" />
          <div className="h-12 rounded-xl fb-shimmer" />
        </div>
        <div className="flex items-center gap-2.5 w-full max-w-xs">
          <div className="h-10 flex-1 rounded-xl fb-shimmer" />
          <div className="h-10 flex-1 rounded-xl fb-shimmer" />
        </div>
      </div>

      <div className="p-4 grid grid-cols-3 gap-2">
        {[0, 1, 2, 3, 4, 5].map((tile) => (
          <div key={tile} className="aspect-square rounded-xl fb-shimmer" />
        ))}
      </div>
    </div>
  );
};
