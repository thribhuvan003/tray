# Load test results

27 December 2026. Laptop with an Intel i5-12450H and 8 GB of memory, Docker Desktop on Windows 11. PostgreSQL 17 with default durability, Kafka 4.4, k6 1.8.3 with 50 senders, all on the same machine. 20,000 orders and 60,000 webhooks in every run.

All 12 runs ended with 0 lost, 0 wrong and 0 doubled payments, a ledger difference of 0 paise, 19,400 orders placed, 400 refunds due and 200 for review.

| Version | Run | Orders/s | Webhooks/s | Webhook median / p95 / p99 (ms) | Paid to placed median / p99 (s) |
|---|---|---|---|---|---|
| One payment per transaction (`1df421e`) | 1 | 409 | 3387 | 10 / 39.9 / 67.7 | 27.29 / 33.96 |
| | 2 | 398 | 2432 | 12 / 61.5 / 127.6 | 25.13 / 29.33 |
| | 3 | 444 | 3120 | 10.5 / 43 / 81.6 | 23.14 / 28.21 |
| Up to 50 per transaction (`35fa77f`) | 1 | 902 | 2643 | 9.6 / 60.1 / 136.6 | 0.06 / 0.36 |
| | 2 | 809 | 2342 | 11.3 / 66.4 / 128.5 | 0.12 / 0.55 |
| | 3 | 816 | 2390 | 11.8 / 62.7 / 140.3 | 0.07 / 0.52 |
| Same, 25 connections (not kept) | 1 | 590 | 1979 | 16.6 / 64 / 141.9 | 8.79 / 16.66 |
| | 2 | 719 | 2411 | 14.6 / 49.7 / 91 | 7.91 / 12.31 |
| | 3 | 685 | 2211 | 14.5 / 54.9 / 125.1 | 7.34 / 10.91 |

## With crashes

Same version as `35fa77f`. The service gets `SIGKILL` at about 25% and 60% of the orders, with a Kafka restart in between. "Refused" webhooks got no answer and were sent again, as Razorpay does.

| Run | Killed at orders | Recording again after | Refused webhooks | Lost or doubled |
|---|---|---|---|---|
| 1 | 6,128 and 13,165 | 16.0 s and 19.1 s | 2,399 | 0 |
| 2 | 6,183 and 12,789 | 16.3 s and 16.5 s | 2,100 | 0 |
| 3 | 5,845 and 12,601 | 16.7 s and 17.2 s | 2,200 | 0 |

## Can the check fail?

Two versions broken on purpose, 1,000 orders each:

| Change | Result |
|---|---|
| Unique keys removed | Failed: 970 double charges, every paid order |
| Database drops some events after a 200 answer | Failed: 4 lost payments, every dropped one |
