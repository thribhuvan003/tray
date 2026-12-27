package app.tray.payments.ledger;

/** Who a payment belongs to. */
public enum Account {
	/** The order was paid: the stall is owed this. */
	STALL,
	/** The order had closed: the customer is owed this. */
	REFUND_DUE,
	/** Wrong amount or no matching order: a person must decide. */
	REVIEW;

	String column() {
		return name().toLowerCase();
	}
}
