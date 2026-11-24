import { useEffect } from 'react';

import { Home } from '@/components/home';
import { RunMap } from '@/components/run-map';
import { useProximity } from '@/hooks/use-proximity';
import { useRunStore } from '@/store/run-store';

/** Run tab: the home dashboard when idle, the in-run screen (with the map) during a run. */
export default function RunTab() {
  const running = useRunStore((s) => s.run != null);
  const hydrate = useRunStore((s) => s.hydrate);
  useEffect(() => {
    hydrate();
  }, [hydrate]);
  useProximity();
  return running ? <RunMap /> : <Home />;
}
