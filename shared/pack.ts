/**
 * Lossless compact form of any JSON value, for store files and large API responses. Objects with the same keys share one
 * list of keys, and their values stand together by key, so no key is repeated and similar values compress well.
 * `unpack(JSON.parse(JSON.stringify(pack(value))))` prints the same JSON as `value`, numbers and key order included.
 *
 * In `root` and in the columns an array is `[0, …items]`, a dictionary of many keys is `[-1, keys, …values]` and an
 * object is `[n]`: the next unread row of `shapes[n - 1]`. Anything else is the value itself.
 */
type Shape = [keys: string[], columns: unknown[][]];
export interface Packed { root: unknown; shapes: Shape[] }

/** An object with more keys is read as a dictionary by mint or time, not as a record. */
const recordKeys = 64;

export function pack(value: unknown): Packed {
  const shapes: Shape[] = [];
  const known = new Map<string, number>();
  const encode = (item: unknown): unknown => {
    if (item === null || typeof item !== 'object') return item;
    if ('toJSON' in item && typeof item.toJSON === 'function') return encode(item.toJSON());
    if (Array.isArray(item)) return [0, ...item.map(encode)];
    const record = item as Record<string, unknown>;
    const keys = Object.keys(record).filter((key) => record[key] !== undefined);
    if (keys.length > recordKeys) return [-1, keys, ...keys.map((key) => encode(record[key]))];
    const id = JSON.stringify(keys);
    let shape = known.get(id);
    if (shape === undefined) {
      shape = shapes.push([keys, [[], ...keys.map(() => [])]]) - 1;
      known.set(id, shape);
    }
    // The first column only counts rows: an object nested in one of the same shape takes the next row.
    const columns = shapes[shape][1];
    const row = columns[0].push(0) - 1;
    keys.forEach((key, index) => { columns[index + 1][row] = encode(record[key]); });
    return [shape + 1];
  };
  const root = encode(value);
  return { root, shapes: shapes.map(([keys, columns]) => [keys, columns.slice(1)]) };
}

export function unpack<T>({ root, shapes }: Packed): T {
  const next = shapes.map(() => 0);
  const decode = (item: unknown): unknown => {
    if (!Array.isArray(item)) return item;
    const [kind] = item as [number];
    if (kind === 0) return item.slice(1).map(decode);
    if (kind === -1) return Object.fromEntries((item[1] as string[]).map((key, index) => [key, decode(item[index + 2])]));
    const [keys, columns] = shapes[kind - 1];
    const row = next[kind - 1]++;
    const record: Record<string, unknown> = {};
    for (let index = 0; index < keys.length; index++) record[keys[index]] = decode(columns[index][row]);
    return record;
  };
  return decode(root) as T;
}
