// Downloads the small answer-matching model into models/ at build time, so the server starts without fetching it.
import { fileURLToPath } from 'node:url';
import { env, pipeline } from '@huggingface/transformers';

env.cacheDir = fileURLToPath(new URL('../models', import.meta.url));
const embed = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });
await embed(['ready'], { pooling: 'mean', normalize: true });
console.log('Answer-matching model ready in models/.');
