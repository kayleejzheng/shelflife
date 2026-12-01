// Capture once for a mounted app session. Async continuations must never select
// a different backend after a demo start, reset, or exit.
export function captureClient<T extends object>(live: T, enabled: () => boolean, local: () => object): T {
  const demo = enabled();
  const service = demo ? local() : live;
  return new Proxy(live, {
    get(_target, property) {
      const value = Reflect.get(service, property, service);
      if (demo && value === undefined) throw new Error(`The demo does not support ${String(property)}.`);
      return typeof value === 'function' ? value.bind(service) : value;
    },
  });
}
