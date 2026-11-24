import { describe, expect, it } from '@jest/globals';

import { paintShape } from '../paint';

describe('paintShape', () => {
  it('is deterministic for a seed and size', () => {
    expect(paintShape('RUN SOLO', 330, 76)).toEqual(paintShape('RUN SOLO', 330, 76));
  });
  it('differs between buttons', () => {
    expect(paintShape('RUN SOLO', 330, 76).body).not.toEqual(paintShape('FREE RUN', 330, 76).body);
  });
  it('produces a closed path that covers the box', () => {
    const s = paintShape('END RUN', 300, 64);
    expect(s.body.startsWith('M')).toBe(true);
    expect(s.body.endsWith('Z')).toBe(true);
    const nums = s.body.replace(/[MLZ]/g, ' ').trim().split(/\s+/).map(Number);
    const xs = nums.filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBeLessThanOrEqual(s.pad + 2);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(s.pad + 300 - 2);
  });
});
