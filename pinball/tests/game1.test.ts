import { it } from 'vitest';
import { games } from './games';

it('whole games run to the end without stalling', () => games(2), 60000);
