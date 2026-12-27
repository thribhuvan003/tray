package app.tray.payments.webhook;

import java.io.IOException;
import java.io.InputStream;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Saves a payment event and answers. The work happens later, so Razorpay is never kept waiting.
 * A 200 means the event is on disk. Anything else makes Razorpay send it again.
 */
@RestController
class WebhookController {

	private static final Logger log = LoggerFactory.getLogger(WebhookController.class);
	private static final Set<String> HANDLED = Set.of("payment.captured", "payment.failed");
	private static final int MAX_BODY = 64 * 1024;

	private final Signature signature;
	private final JsonMapper json;
	private final JdbcClient db;

	WebhookController(Signature signature, JsonMapper json, JdbcClient db) {
		this.signature = signature;
		this.json = json;
		this.db = db;
	}

	@PostMapping("/webhooks/razorpay")
	void receive(InputStream request,
			@RequestHeader(name = "X-Razorpay-Signature", required = false) String sent) throws IOException {
		byte[] body = request.readNBytes(MAX_BODY + 1);
		if (body.length > MAX_BODY) {
			throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE);
		}
		if (!signature.matches(body, sent)) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
		}

		JsonNode root = parse(body);
		String event = root.path("event").asString("");
		if (!HANDLED.contains(event)) {
			return;
		}
		JsonNode payment = root.at("/payload/payment/entity");
		String paymentId = payment.path("id").asString("");
		long amount = payment.path("amount").asLong(0);
		if (paymentId.isBlank() || amount <= 0) {
			log.error("{} without a payment id or amount", event);
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}

		db.sql("""
				insert into payments.webhook_event (event, payment_id, razorpay_order_id, order_id, amount_paise)
				values (?, ?, ?, ?, ?)
				on conflict do nothing
				""")
				.params(event, paymentId, payment.path("order_id").asString(null),
						uuid(payment.at("/notes/order").asString("")), amount)
				.update();
	}

	private JsonNode parse(byte[] body) {
		try {
			return json.readTree(body);
		} catch (JacksonException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
		}
	}

	/** Null when Tray's order id is missing or broken. The money still gets recorded, for review. */
	private static UUID uuid(String value) {
		try {
			return UUID.fromString(value);
		} catch (IllegalArgumentException e) {
			return null;
		}
	}
}
