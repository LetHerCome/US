// Molte persone insieme (22/12/2026). Tre limiti che con poche coppie non si vedono:
//   * .in(...) finisce nell'indirizzo della richiesta: con qualche centinaio di chiavi
//     è troppo lungo, la lettura fallisce e il lavoro del cron non manda niente a nessuno;
//   * una select senza range si ferma a 1000 righe, senza errore;
//   * un invio alla volta: con tante persone il giro dura minuti.
// Puro, come gli altri core: Deno nelle Edge, Node nei test.

// Le chiavi di push_event_log arrivano a ~90 caratteri: 50 stanno comode in un indirizzo.
export const IN_CHUNK = 50;
export const PAGE_ROWS = 1000;
export const SEND_AT_ONCE = 8;

/** `read(part)` for every 50 values; { data, error } like one query (the first error wins). */
export async function selectIn(values, read) {
  const all = [...new Set(values || [])];
  const data = [];
  for (let i = 0; i < all.length; i += IN_CHUNK) {
    const { data: rows, error } = await read(all.slice(i, i + IN_CHUNK));
    if (error) return { data: null, error };
    data.push(...(rows || []));
  }
  return { data, error: null };
}

/** Every row, a page at a time. `read(from, to)` must have a stable order. */
export async function selectAll(read) {
  const data = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data: rows, error } = await read(from, from + PAGE_ROWS - 1);
    if (error) return { data: null, error };
    data.push(...(rows || []));
    if ((rows || []).length < PAGE_ROWS) return { data, error: null };
  }
}

/** Array.map with at most `size` at once; the results keep the order of the items. */
export async function mapSome(items, work, size = SEND_AT_ONCE) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next; next += 1; out[i] = await work(items[i], i); }
  }));
  return out;
}
