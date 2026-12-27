# Tray payments

A Java service that takes Razorpay payment webhooks, records every rupee in a ledger, and totals what each stall is owed. It runs beside Tray and is **not used by the live site yet**.

## Results

Load test on one laptop: 20,000 made-up orders, each payment event sent 3 times in shuffled order (60,000 webhooks).

| | |
|---|---|
| Double charges | **0** |
| Lost payments | **0** |
| Ledger difference | **₹0.00** |
| Speed | **816 orders/s**, 2,390 webhooks/s |
| Webhook answer time | 11 ms median, 63 ms p95, 137 ms p99 |
| Paid to placed | 0.07 s median, 0.52 s p99 |

The three zeros also held with the service killed twice and Kafka restarted once mid-run, three runs in a row. After a kill it was recording payments again in about 17 seconds.

Speeds are the middle of 3 runs. Raw output: [`load/results.md`](load/results.md).

## How it works

```mermaid
flowchart LR
  R[Razorpay] -->|webhook| I[Check signature,<br/>save once, answer]
  I --> W[Workers]
  W -->|one transaction| D[(Order, ledger<br/>and outbox)]
  D --> K[Kafka] --> S[Daily total<br/>per stall]
```

| Problem | What stops it |
|---|---|
| Same webhook sent again | Unique key on event and payment id |
| Crash halfway through a payment | Order, ledger and outgoing message commit together |
| Crash before Kafka gets the message | It waits in the outbox table and is sent on restart |
| Kafka delivers twice | The payment id is saved in the same statement as the total |
| Payment for an expired order | Recorded as owed to the customer; Tray's reconcile job refunds it |
| Wrong amount, or no such order | Recorded for review; the order is not placed |
| Bad code writing the ledger | PostgreSQL rejects entries that don't add up to zero, and any edit |

The payment rules stay in Tray's `safe_capture_payment` SQL function, so the website and this service can't disagree.

## What made it faster

| Version | Orders/s | Paid to placed, median |
|---|---|---|
| One payment per transaction | 409 | 25 s |
| **Up to 50 payments per transaction** | **816** | **0.07 s** |
| Same, with 25 database connections instead of 10 | 685 | 7.9 s |

Sampling PostgreSQL during the first version showed a third of the time going to disk commits, so payments now share one. More connections made it worse: webhooks crowded out the workers. The cost of batching is a slower p99 webhook answer, 137 ms against 82 ms.

## Run it

You need Docker, nothing else.

```bash
bash load/run.sh 1000              # quick check
bash load/run.sh 20000             # the numbers above
CRASH=1 bash load/run.sh 20000     # with two kills and a Kafka restart
```

The script fails if a payment is lost, wrong or doubled. It works out the expected result from the test data, not from the service.

Tests (Java 25 and Docker): `mvn verify`

`GET :8081/actuator/audit` shows anything missing, doubled or unbalanced at any time.

## Limits

- The laptop ran the database, Kafka, the service and the load generator together. A server would give different speeds.
- Tested with made-up payments, not real Razorpay traffic.
- One Kafka broker and one copy of the service. More copies should be safe, since workers lock rows, but that is not tested.
- To go live it needs a host for Java and Kafka, a database user allowed to call Tray's payment functions, and Razorpay's webhook URL pointed at it.
