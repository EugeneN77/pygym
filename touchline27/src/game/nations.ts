import type { Nation } from '../sim/types';

/** Who plays against them. */
export const other = (nation: Nation): Nation => nation === 'RSA' ? 'NZL' : 'RSA';
