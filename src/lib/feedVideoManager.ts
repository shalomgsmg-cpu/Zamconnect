// Coordinates feed videos using IntersectionObserver so only 1 video plays at a time.

interface TrackedVideo {
  video: HTMLVideoElement;
  container: HTMLElement;
  ratio: number;
  centerDistance: number;
  userPausedInView: boolean;
}

const trackedVideos = new Map<HTMLElement, TrackedVideo>();
const programmaticPauses = new WeakSet<HTMLVideoElement>();
let observer: IntersectionObserver | null = null;
let visibilityListenerAttached = false;
let currentWinner: TrackedVideo | null = null;

function pauseVideoProgrammatically(video: HTMLVideoElement) {
  if (!video.paused) {
    programmaticPauses.add(video);
    video.pause();
  }
}

function pauseOtherVideos(activeVideo: HTMLVideoElement | null) {
  trackedVideos.forEach((entry) => {
    if (entry.video !== activeVideo) {
      pauseVideoProgrammatically(entry.video);
    }
  });

  if (typeof document !== 'undefined') {
    document.querySelectorAll('video').forEach((el) => {
      if (el !== activeVideo && !el.paused) {
        programmaticPauses.add(el);
        el.pause();
      }
    });
  }
}

function computeCenterDistance(rect: DOMRectReadOnly): number {
  const viewportHeight =
    typeof window !== 'undefined' ? window.innerHeight || 800 : 800;
  const viewportCenter = viewportHeight / 2;
  const elCenter = rect.top + rect.height / 2;
  return Math.abs(elCenter - viewportCenter);
}

function pickBestVisibleVideo(): TrackedVideo | null {
  const candidates: TrackedVideo[] = [];
  trackedVideos.forEach((entry) => {
    if (entry.ratio >= 0.45) {
      entry.centerDistance = computeCenterDistance(
        entry.container.getBoundingClientRect()
      );
      candidates.push(entry);
    }
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    // If both are mostly visible (>= 0.75), prefer the one closest to viewport center
    if (a.ratio >= 0.75 && b.ratio >= 0.75) {
      return a.centerDistance - b.centerDistance;
    }
    // Otherwise prefer higher visible ratio, breaking ties by center proximity
    if (Math.abs(b.ratio - a.ratio) > 0.08) {
      return b.ratio - a.ratio;
    }
    return a.centerDistance - b.centerDistance;
  });

  return candidates[0];
}

function tryAutoPlay(entry: TrackedVideo) {
  if (entry.userPausedInView) return;
  if (!entry.video.paused) {
    pauseOtherVideos(entry.video);
    return;
  }

  pauseOtherVideos(entry.video);
  entry.video.play().catch(() => {
    // Ensure muted and retry once if browser blocked unmuted autoplay
    entry.video.muted = true;
    entry.video.play().catch(() => undefined);
  });
}

function evaluatePlayback() {
  if (typeof document !== 'undefined') {
    if (document.hidden || document.querySelector('[aria-modal="true"]')) {
      currentWinner = null;
      pauseOtherVideos(null);
      return;
    }
  }

  const best = pickBestVisibleVideo();
  currentWinner = best;

  // Pause every video that is not the single visible winner
  trackedVideos.forEach((entry) => {
    if (entry !== best) {
      pauseVideoProgrammatically(entry.video);
    }
  });

  if (best) {
    tryAutoPlay(best);
  }
}

function ensureObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }

  if (!visibilityListenerAttached && typeof document !== 'undefined') {
    visibilityListenerAttached = true;
    document.addEventListener('visibilitychange', () => {
      evaluatePlayback();
    });
  }

  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const ioEntry of entries) {
          const tracked = trackedVideos.get(ioEntry.target as HTMLElement);
          if (!tracked) continue;

          const nextRatio = ioEntry.isIntersecting ? ioEntry.intersectionRatio : 0;
          tracked.ratio = nextRatio;
          tracked.centerDistance = computeCenterDistance(ioEntry.boundingClientRect);

          // Auto-pause immediately & reset manual-pause flag when scrolled out of view
          if (nextRatio < 0.25) {
            tracked.userPausedInView = false;
            pauseVideoProgrammatically(tracked.video);
          }
        }
        evaluatePlayback();
      },
      {
        threshold: [0, 0.25, 0.45, 0.6, 0.75, 0.9, 1.0],
      }
    );
  }

  return observer;
}

export function registerFeedVideo(
  container: HTMLElement,
  video: HTMLVideoElement
): () => void {
  // Mute videos by default so browser autoplay always works
  video.defaultMuted = true;
  video.muted = true;

  const entry: TrackedVideo = {
    video,
    container,
    ratio: 0,
    centerDistance: Number.MAX_SAFE_INTEGER,
    userPausedInView: false,
  };
  trackedVideos.set(container, entry);

  const handlePlay = () => {
    programmaticPauses.delete(video);
    entry.userPausedInView = false;
    pauseOtherVideos(video);
  };

  const handlePause = () => {
    if (programmaticPauses.has(video)) {
      programmaticPauses.delete(video);
      return;
    }
    if (entry.ratio >= 0.45 && typeof document !== 'undefined' && !document.hidden) {
      entry.userPausedInView = true;
    }
  };

  const handleCanPlay = () => {
    if (currentWinner === entry && video.paused && !entry.userPausedInView) {
      tryAutoPlay(entry);
    }
  };

  video.addEventListener('play', handlePlay);
  video.addEventListener('pause', handlePause);
  video.addEventListener('canplay', handleCanPlay);

  const obs = ensureObserver();
  obs?.observe(container);

  return () => {
    video.removeEventListener('play', handlePlay);
    video.removeEventListener('pause', handlePause);
    video.removeEventListener('canplay', handleCanPlay);
    obs?.unobserve(container);
    pauseVideoProgrammatically(video);
    if (currentWinner === entry) {
      currentWinner = null;
    }
    trackedVideos.delete(container);
    evaluatePlayback();
  };
}
