package app.tray.payments.capture;

import app.tray.payments.ledger.Account;
import app.tray.payments.ledger.Ledger;
import app.tray.payments.outbox.Outbox;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Turns one saved event into an order update, ledger entries and an outgoing message.
 * All of it commits together, so a crash leaves either everything or nothing.
 */
@Service
class CaptureService {

	private static final Logger log = LoggerFactory.getLogger(CaptureService.class);
	/** About five minutes of waiting for an order that is not visible yet. */
	private static final int ORDER_ATTEMPTS = 10;

	private final JdbcClient db;
	private final TransactionTemplate tx;
	private final Ledger ledger;
	private final Outbox outbox;

	CaptureService(JdbcClient db, TransactionTemplate tx, Ledger ledger, Outbox outbox) {
		this.db = db;
		this.tx = tx;
		this.ledger = ledger;
		this.outbox = outbox;
	}

	record Event(long id, String event, String paymentId, String razorpayOrderId, UUID orderId,
			long amountPaise, int attempts) {
	}

	/** Returns false when nothing is waiting. */
	boolean processNext() {
		Event[] claimed = new Event[1];
		try {
			return tx.execute(status -> {
				Optional<Event> next = claim();
				next.ifPresent(event -> {
					claimed[0] = event;
					process(event);
				});
				return next.isPresent();
			});
		} catch (RuntimeException e) {
			if (claimed[0] == null) {
				throw e;
			}
			// The transaction is gone, so step aside: one bad event must not block the rest.
			log.error("event {} failed, will retry", claimed[0].id(), e);
			postpone(claimed[0]);
			return true;
		}
	}

	private Optional<Event> claim() {
		return db.sql("""
				select id, event, payment_id, razorpay_order_id, order_id, amount_paise, attempts
				from payments.webhook_event
				where done_at is null and due_at <= now()
				order by id
				limit 1
				for update skip locked
				""").query(Event.class).optional();
	}

	private void process(Event event) {
		UUID tenantId = tenantOf(event.orderId());
		if (tenantId == null && event.orderId() != null && event.attempts() < ORDER_ATTEMPTS) {
			postpone(event);
			return;
		}
		if (event.event().equals("payment.failed")) {
			finish(event, tenantId == null ? "not_found" : fail(event, tenantId));
			return;
		}

		String result = tenantId == null || event.razorpayOrderId() == null ? "not_found" : capture(event, tenantId);
		Account owner = switch (result) {
			case "captured" -> Account.STALL;
			case "late_payment" -> Account.REFUND_DUE;
			// Tray's own payment check can get there first. Its answer decides.
			case "already_captured" -> wasLate(event) ? Account.REFUND_DUE : Account.STALL;
			case "amount_mismatch", "not_found" -> Account.REVIEW;
			default -> throw new IllegalStateException("unexpected capture result " + result);
		};
		ledger.record(event.paymentId(), owner, tenantId, event.orderId(), event.amountPaise());
		if (owner == Account.STALL) {
			outbox.paymentCaptured(event.paymentId(), tenantId, event.amountPaise());
		}
		finish(event, result);
	}

	private UUID tenantOf(UUID orderId) {
		return orderId == null ? null
				: db.sql("select tenant_id from public.orders where id = ?")
						.param(orderId).query(UUID.class).optional().orElse(null);
	}

	/** Tray's own function, so the website and this service share one set of payment rules. */
	private String capture(Event event, UUID tenantId) {
		return db.sql("select public.safe_capture_payment(?, ?, ?, ?, ?, ?)")
				.params(event.orderId(), tenantId, event.paymentId(), event.razorpayOrderId(),
						event.amountPaise(), event.event() + ":" + event.paymentId())
				.query(String.class).single();
	}

	private String fail(Event event, UUID tenantId) {
		return db.sql("select public.safe_fail_payment(?, ?, ?)")
				.params(event.orderId(), tenantId, event.razorpayOrderId())
				.query(String.class).single();
	}

	private boolean wasLate(Event event) {
		return db.sql("""
				select exists (select 1 from public.order_events
				  where order_id = ? and event_type = 'late_payment'
				    and payload ->> 'razorpay_payment_id' = ?)
				""").params(event.orderId(), event.paymentId()).query(Boolean.class).single();
	}

	private void finish(Event event, String result) {
		db.sql("update payments.webhook_event set done_at = clock_timestamp(), result = ? where id = ?")
				.params(result, event.id()).update();
	}

	/** Waits 1, 2, 4 ... 60 seconds. */
	private void postpone(Event event) {
		db.sql("""
				update payments.webhook_event
				set attempts = attempts + 1, due_at = now() + least(60, 2 ^ least(attempts, 6)) * interval '1 second'
				where id = ?
				""").param(event.id()).update();
	}
}
