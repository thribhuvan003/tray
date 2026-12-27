package app.tray.payments.outbox;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Messages waiting for Kafka. Call inside the payment's transaction. */
@Component
public class Outbox {

	private final JdbcClient db;

	Outbox(JdbcClient db) {
		this.db = db;
	}

	public void paymentCaptured(String paymentId, UUID tenantId, long amountPaise) {
		db.sql("""
				insert into payments.outbox (key, payload)
				values (:tenant, json_build_object(
				  'payment_id', :payment, 'tenant_id', :tenant, 'amount_paise', :amount,
				  'day', (now() at time zone 'Asia/Kolkata')::date)::text)
				""")
				.param("tenant", tenantId.toString())
				.param("payment", paymentId)
				.param("amount", amountPaise)
				.update();
	}
}
