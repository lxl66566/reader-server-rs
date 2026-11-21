// isServerUnavailable 边界：缓存回退仅覆盖"服务端不可用"，语义性 4xx 不回退。
import { describe, expect, it } from 'vitest';

import { ApiError } from '../api/client';
import { isServerUnavailable } from './net';

describe('isServerUnavailable', () => {
  it('网络层失败与 5xx（含反代 502/503/504）视为不可用', () => {
    for (const status of [0, 500, 502, 503, 504]) {
      expect(isServerUnavailable(new ApiError(status, 'err'))).toBe(true);
    }
  });

  it('语义性 4xx 与非 ApiError 不触发缓存回退', () => {
    for (const status of [401, 403, 404, 429]) {
      expect(isServerUnavailable(new ApiError(status, 'err'))).toBe(false);
    }
    expect(isServerUnavailable(new Error('err'))).toBe(false);
    expect(isServerUnavailable(undefined)).toBe(false);
  });
});
