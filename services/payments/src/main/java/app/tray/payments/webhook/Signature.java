package app.tray.payments.webhook;

import app.tray.payments.PaymentsProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/** Razorpay signs the raw body with HMAC-SHA256. */
@Component
class Signature {

	private final SecretKeySpec key;

	Signature(PaymentsProperties properties) {
		key = new SecretKeySpec(properties.webhookSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}

	boolean matches(byte[] body, String signature) {
		if (signature == null) {
			return false;
		}
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(key);
			// isEqual takes the same time wherever the first difference is.
			return MessageDigest.isEqual(mac.doFinal(body), HexFormat.of().parseHex(signature));
		} catch (IllegalArgumentException notHex) {
			return false;
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}
}
