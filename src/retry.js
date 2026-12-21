import { sleep } from './sleep.js';

export async function retry(task, { attempts = 3, delay = 100, shouldRetry = () => true } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task(attempt);
    } catch (error) {
      lastError = error;
      if (attempt === attempts || !shouldRetry(error)) break;
      await sleep(delay * 2 ** (attempt - 1));
    }
  }
  throw lastError;
}
