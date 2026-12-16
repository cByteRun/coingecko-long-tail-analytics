import { useSyncExternalStore } from 'react';

const desktopPreview = '(min-width: 80rem)';

function subscribe(update: () => void) {
  const media = window.matchMedia(desktopPreview);
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}

const isDesktop = () => window.matchMedia(desktopPreview).matches;

export function useDesktopPreview() {
  return useSyncExternalStore(subscribe, isDesktop);
}
