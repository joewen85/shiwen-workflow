'use client';

import { Inspector } from 'react-dev-inspector';

export function DevInspector() {
  return <Inspector keys={['shift', 'command', 'i']} onInspectElement={() => {}} />;
}
