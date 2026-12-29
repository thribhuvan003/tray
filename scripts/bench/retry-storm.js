import http from "k6/http";
import { check } from "k6";

const base = __ENV.BENCH_BASE || "http://127.0.0.1:4055";
const key = __ENV.STORM_KEY || "storm-shared-key";

export const options = {
  vus: Number(__ENV.BENCH_VUS || 20),
  duration: __ENV.BENCH_DURATION || "15s",
  summaryTrendStats: ["avg", "p(95)", "p(99)"],
};

export default function () {
  const res = http.post(
    `${base}/checkout`,
    JSON.stringify({ key }),
    { headers: { "content-type": "application/json" } }
  );
  check(res, {
    "status 200": (r) => r.status === 200,
    "created or replayed": (r) => {
      const body = r.json();
      return body && (body.status === "created");
    },
  });
}
