import { join } from 'path';
import { fileURLToPath } from 'url';

export const rootDir = fileURLToPath(new URL('../..', import.meta.url));
export const srcDir = join(rootDir, 'src');

export const RandomLoadingMessage = ['Computing...', 'Thinking...', 'Cooking some food', 'Give me a moment', 'Loading...'];
