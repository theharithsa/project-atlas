import { collectPortfolio } from './github.js';

export function createFeed(load = collectPortfolio, clock = Date.now) {
  let cached,
    expires = 0,
    pending;
  const get = async () => {
    if (clock() < expires && cached) return cached;
    if (!pending)
      pending = load()
        .then((result) => {
          cached = result;
          expires = clock() + (result.unavailable.length ? 20_000 : 60_000);
          return result;
        })
        .finally(() => {
          pending = undefined;
        });
    return pending;
  };
  // Secondary views can reuse verified public membership without starting
  // another owner-wide refresh or extending the original visibility window.
  get.peek = () => clock() < expires ? cached : null;
  return get;
}
export const currentPortfolio = createFeed();
