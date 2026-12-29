import http from "k6/http";
import { check } from "k6";

const path = __ENV.BENCH_PATH || "/menu";
const base = __ENV.BENCH_BASE || "http://127.0.0.1:4055";

export const options = {
  vus: Number(__ENV.BENCH_VUS || 20),
  duration: __ENV.BENCH_DURATION || "30s",
  summaryTrendStats: ["avg", "min", "med", "p(95)", "p(99)", "max"],
};

export default function () {
  let res;
  if (path === "/checkout") {
    res = http.post(
      `${base}/checkout`,
      JSON.stringify({ key: `k6-${__VU}-${__ITER}-${Date.now()}` }),
      { headers: { "content-type": "application/json" } }
    );
  } else {
    res = http.get(`${base}${path}`);
  }
  check(res, {
    "status 200": (r) => r.status === 200,
    "body present": (r) => r.body && r.body.length > 2,
  });
}
