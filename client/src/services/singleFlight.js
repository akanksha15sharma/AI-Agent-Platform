// Share pending work only; clear after cancellation so remounts can refresh.
// Each hook owns an instance: nothing is cached across users or components.
export function singleFlight(task) {
  let pending;
  function run(...args) {
    if (pending) return pending;
    let result;
    try { result = task(...args); } catch (error) { result = Promise.reject(error); }
    const current = Promise.resolve(result).finally(() => {
      if (pending === current) pending = undefined;
    });
    pending = current;
    return current;
  }
  run.clear = () => { pending = undefined; };
  return run;
}
