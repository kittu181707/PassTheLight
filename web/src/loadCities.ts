import type { City } from "@ptl/shared";
type Search = (query: string) => Promise<City[]>;
let pending: Promise<Search> | undefined;
export function loadCities() {
  return (pending ??= new Promise<Search>((resolve, reject) => {
    const worker = new Worker(new URL("./places.worker.ts", import.meta.url), {
      type: "module",
    });
    let serial = 0;
    const requests = new Map<
      number,
      { resolve: (rows: City[]) => void; reject: () => void }
    >();
    function fail() {
      worker.terminate();
      pending = undefined;
      reject();
      requests.forEach((r) => r.reject());
      requests.clear();
    }
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.failed) return fail();
      if (data.ready) {
        resolve(
          (query) =>
            new Promise((resolve, reject) => {
              const id = ++serial;
              requests.set(id, { resolve, reject });
              worker.postMessage({ id, query });
            }),
        );
      } else {
        requests.get(data.id)?.resolve(data.rows);
        requests.delete(data.id);
      }
    };
    void fetch(new URL("./assets/cities.bin", import.meta.url))
      .then(async (res) => {
        if (!res.ok) throw Error("Places unavailable");
        const data = await res.arrayBuffer();
        worker.postMessage(data, [data]);
      })
      .catch(fail);
  }).catch((error) => {
    pending = undefined;
    throw error;
  }));
}
