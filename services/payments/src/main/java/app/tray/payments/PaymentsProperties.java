package app.tray.payments;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("tray.payments")
public record PaymentsProperties(String webhookSecret, int workers) {

	public PaymentsProperties {
		if (webhookSecret == null || webhookSecret.isBlank()) {
			throw new IllegalArgumentException("RAZORPAY_WEBHOOK_SECRET is not set");
		}
	}
}
