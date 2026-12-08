import { getCoinGecko } from '../src/coingecko.js';

const {
  plan,
  rate_limit_request_per_minute: requestsPerMinute,
  monthly_call_credit: monthlyCredits,
  current_total_monthly_calls: usedCredits,
  current_remaining_monthly_calls: remainingCredits,
} = await getCoinGecko('/key');

console.log(JSON.stringify({ plan, requestsPerMinute, monthlyCredits, usedCredits, remainingCredits }, null, 2));
