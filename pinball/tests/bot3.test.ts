import { it } from 'vitest';
import { bot } from './bot';

it('five minutes of play: no escaped or stuck balls', bot, 60000);
