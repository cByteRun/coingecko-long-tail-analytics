import { takeSnapshot } from '../server/snapshot.ts';

const result = await takeSnapshot();
console.log(JSON.stringify(result, null, 2));
process.exit(0);
