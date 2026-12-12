import { describe, expect, it } from 'vitest';

import { APP_NAME } from './index';

describe('@lj/shared', () => {
  it('exporta o nome do app', () => {
    expect(APP_NAME).toBe('LJ');
  });
});
