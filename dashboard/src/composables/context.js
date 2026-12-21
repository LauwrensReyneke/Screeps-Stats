// The colony's data, verdicts, summaries and navigation, provided once by
// App and injected by each view, so no view needs a dozen props passed down.

import { inject } from 'vue';

export const COLONY = Symbol('colony');

/** { colony, status, summaries, route, go, goTo, openRoom } */
export function useColony() {
  const ctx = inject(COLONY, null);
  if (!ctx) throw new Error('useColony() outside the App provider');
  return ctx;
}
