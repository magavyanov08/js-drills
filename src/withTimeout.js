export class TimeoutError extends Error {
  constructor(ms) {
    super(`Превышено время ожидания: ${ms} мс`);
    this.name = 'TimeoutError';
  }
}

export function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
