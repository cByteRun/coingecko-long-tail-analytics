import { cg, sourceMode } from '../server/coingecko.ts';

if (sourceMode() !== 'pro') {
  console.error('Set COINGECKO_API in .env to read the Analyst quota.');
  process.exit(1);
}
const key = await cg('/key', {}, 0);
console.log(JSON.stringify({
  plan: key.plan, requestsPerMinute: key.rate_limit_request_per_minute, monthlyCredits: key.monthly_call_credit,
  usedCredits: key.current_total_monthly_calls, remainingCredits: key.current_remaining_monthly_calls,
}, null, 2));
