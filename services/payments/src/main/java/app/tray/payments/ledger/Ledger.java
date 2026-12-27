package app.tray.payments.ledger;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Two entries per payment that add up to zero. The database rejects anything else. */
@Component
public class Ledger {

	private final JdbcClient db;

	Ledger(JdbcClient db) {
		this.db = db;
	}

	public void record(String paymentId, Account owner, UUID tenantId, UUID orderId, long amountPaise) {
		db.sql("""
				insert into payments.ledger_entry (payment_id, account, tenant_id, order_id, amount_paise)
				values (:payment, 'gateway', :tenant, :order, :amount),
				       (:payment, :owner, :tenant, :order, -:amount)
				""")
				.param("payment", paymentId)
				.param("owner", owner.column())
				.param("tenant", tenantId, java.sql.Types.OTHER)
				.param("order", orderId, java.sql.Types.OTHER)
				.param("amount", amountPaise)
				.update();
	}
}
