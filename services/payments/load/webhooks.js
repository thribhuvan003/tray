// Sends every payment event 3 times in shuffled order, like a payment gateway on a bad day.
import crypto from 'k6/crypto';
import exec from 'k6/execution';
import http from 'k6/http';
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter, Trend } from 'k6/metrics';

const orders = Number(__ENV.ORDERS);
const deliveries = new SharedArray('deliveries', () => {
  const list = Array.from({ length: orders * 3 }, (_, i) => i % orders);
  let seed = 42;
  for (let i = list.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
});

const answered = new Trend('answered_ms', true);
const refused = new Counter('refused');

export const options = {
  summaryTrendStats: ['med', 'p(95)', 'p(99)'],
  scenarios: {
    webhooks: { executor: 'shared-iterations', vus: 50, iterations: orders * 3, maxDuration: '20m' },
  },
};

export default function () {
  const n = deliveries[exec.scenario.iterationInTest];
  const id = crypto.md5(`order-${n}`, 'hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  const amount = 2000 + ((n * 37) % 20000) - (n % 100 === 2 ? 500 : 0);
  const body = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_${id}`, order_id: `order_${id}`, amount, notes: { order: id } } } },
  });
  const params = {
    headers: { 'X-Razorpay-Signature': crypto.hmac('sha256', __ENV.SECRET, body, 'hex') },
    timeout: '10s',
  };

  // Razorpay sends an event again until it gets a 200.
  for (;;) {
    const res = http.post(__ENV.TARGET, body, params);
    if (res.status === 200) {
      answered.add(res.timings.duration);
      return;
    }
    refused.add(1);
    sleep(0.5);
  }
}

export function handleSummary({ metrics }) {
  const t = metrics.answered_ms.values;
  const ms = (v) => Number(v.toFixed(1));
  return {
    stdout: JSON.stringify({
      webhooks: metrics.iterations.values.count,
      refused: metrics.refused ? metrics.refused.values.count : 0,
      webhooks_per_second: Math.round(metrics.iterations.values.rate),
      median_ms: ms(t.med),
      p95_ms: ms(t['p(95)']),
      p99_ms: ms(t['p(99)']),
    }) + '\n',
  };
}
