package app.tray.payments;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import app.tray.payments.outbox.OutboxRelay;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.MountableFile;

/** Runs the whole service against real PostgreSQL, with Tray's own schema, and real Kafka. */
@SpringBootTest(properties = "tray.payments.webhook-secret=" + PaymentsTest.SECRET)
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class PaymentsTest {

	static final String SECRET = "test-secret";

	@ServiceConnection
	static final PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine")
			.withDatabaseName("postgres").withUsername("postgres")
			.withCopyFileToContainer(MountableFile.forHostPath("../../supabase"), "/supabase")
			.withCopyFileToContainer(MountableFile.forHostPath("load/init.sh"), "/docker-entrypoint-initdb.d/init.sh");

	@ServiceConnection
	static final KafkaContainer kafka = new KafkaContainer("apache/kafka-native:4.4.0");

	static {
		postgres.start();
		kafka.start();
	}

	@Autowired MockMvc web;
	@Autowired JdbcClient db;
	@Autowired KafkaTemplate<String, String> messages;

	UUID stall;

	@BeforeEach
	void newStall() {
		stall = UUID.randomUUID();
		db.sql("insert into tenants (id, slug, name, college_name) values (?, ?, 'Stall', 'College')")
				.params(stall, stall.toString()).update();
	}

	@Test
	void sameWebhookSentAtTheSameTimeChargesOnce() throws Exception {
		UUID order = order("pending_payment", 5000);
		try (var pool = Executors.newFixedThreadPool(10)) {
			Callable<Integer> send = () -> send("payment.captured", order, 5000);
			for (var answer : pool.invokeAll(IntStream.range(0, 10).mapToObj(i -> send).toList())) {
				assertThat(answer.get()).isEqualTo(200);
			}
		}

		await().untilAsserted(() -> assertThat(stallTotal()).isEqualTo("1 orders, 5000 paise"));
		assertThat(statusOf(order)).isEqualTo("placed");
		assertThat(ledgerOf(order)).isEqualTo("gateway 5000, stall -5000");
	}

	@Test
	void latePaymentIsOwedToTheCustomer() throws Exception {
		UUID order = order("expired", 5000);
		send("payment.captured", order, 5000);

		await().untilAsserted(() -> assertThat(ledgerOf(order)).isEqualTo("gateway 5000, refund_due -5000"));
		assertThat(statusOf(order)).isEqualTo("expired");
	}

	@Test
	void wrongAmountWaitsForReviewAndDoesNotPlaceTheOrder() throws Exception {
		UUID order = order("pending_payment", 5000);
		send("payment.captured", order, 100);

		await().untilAsserted(() -> assertThat(ledgerOf(order)).isEqualTo("gateway 100, review -100"));
		assertThat(statusOf(order)).isEqualTo("pending_payment");
	}

	@Test
	void paymentThatBeatsItsOrderIsMatchedLater() throws Exception {
		UUID order = UUID.randomUUID();
		send("payment.captured", order, 5000);
		await().until(() -> db.sql("select attempts > 0 from payments.webhook_event where order_id = ?")
				.param(order).query(Boolean.class).single());

		insertOrder(order, "pending_payment", 5000);

		await().untilAsserted(() -> assertThat(ledgerOf(order)).isEqualTo("gateway 5000, stall -5000"));
	}

	@Test
	void paymentAlreadyTakenByTheWebsiteStillReachesTheLedger() throws Exception {
		UUID order = order("pending_payment", 5000);
		db.sql("select safe_capture_payment(?, ?, ?, ?, 5000, 'website')")
				.params(order, stall, "pay_" + order, "order_" + order).query(String.class).single();
		send("payment.captured", order, 5000);

		await().untilAsserted(() -> assertThat(ledgerOf(order)).isEqualTo("gateway 5000, stall -5000"));
	}

	@Test
	void failedPaymentClosesTheOrderAndMovesNoMoney() throws Exception {
		UUID order = order("pending_payment", 5000);
		send("payment.failed", order, 5000);

		await().untilAsserted(() -> assertThat(statusOf(order)).isEqualTo("payment_failed"));
		assertThat(ledgerOf(order)).isEqualTo("empty");
	}

	@Test
	void repeatedKafkaMessageIsCountedOnce() throws Exception {
		String message = """
				{"payment_id":"%s","tenant_id":"%s","amount_paise":700,"day":"2026-01-01"}"""
				.formatted(UUID.randomUUID(), stall);
		for (int i = 0; i < 3; i++) {
			messages.send(OutboxRelay.TOPIC, stall.toString(), message).get();
		}
		// Same partition, so once this one is counted the repeats have been read too.
		messages.send(OutboxRelay.TOPIC, stall.toString(), message.replaceFirst(":\"[^\"]+", ":\"last-" + stall)).get();

		await().untilAsserted(() -> assertThat(stallTotal()).isEqualTo("2 orders, 1400 paise"));
	}

	@Test
	void unsignedOrForgedWebhooksAreRejected() throws Exception {
		String body = body("payment.captured", UUID.randomUUID(), 5000);
		assertThat(send(body, null)).isEqualTo(401);
		assertThat(send(body, "not-hex")).isEqualTo(401);
		assertThat(send(body, sign(body + " "))).isEqualTo(401);
		assertThat(send("x".repeat(70_000), "00")).isEqualTo(413);
	}

	@Test
	void databaseRefusesUnbalancedOrEditedLedger() {
		assertThatThrownBy(() -> db.sql("""
				insert into payments.ledger_entry (payment_id, account, amount_paise) values ('odd', 'gateway', 1)
				""").update()).hasMessageContaining("do not add up to zero");
		assertThatThrownBy(() -> db.sql("delete from payments.ledger_entry").update())
				.hasMessageContaining("cannot be changed");
	}

	private UUID order(String status, int paise) {
		UUID id = UUID.randomUUID();
		insertOrder(id, status, paise);
		return id;
	}

	private void insertOrder(UUID id, String status, int paise) {
		db.sql("""
				with o as (insert into orders (id, tenant_id, short_code, status, total_paise)
				  values (:id, :stall, :id::text, :status::order_status, :paise))
				insert into payments (order_id, tenant_id, razorpay_order_id, amount_paise)
				values (:id, :stall, 'order_' || :id, :paise)
				""").params(Map.of("id", id, "stall", stall, "status", status, "paise", paise)).update();
	}

	private int send(String event, UUID order, int paise) throws Exception {
		String body = body(event, order, paise);
		return send(body, sign(body));
	}

	private int send(String body, String signature) throws Exception {
		var request = post("/webhooks/razorpay").content(body);
		if (signature != null) {
			request.header("X-Razorpay-Signature", signature);
		}
		return web.perform(request).andReturn().getResponse().getStatus();
	}

	private static String body(String event, UUID order, int paise) {
		return """
				{"event":"%s","payload":{"payment":{"entity":{"id":"pay_%s","order_id":"order_%s",
				"amount":%d,"notes":{"order":"%s"}}}}}""".formatted(event, order, order, paise, order);
	}

	private static String sign(String body) throws Exception {
		Mac mac = Mac.getInstance("HmacSHA256");
		mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
		return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
	}

	private String statusOf(UUID order) {
		return db.sql("select status::text from orders where id = ?").param(order).query(String.class).single();
	}

	private String ledgerOf(UUID order) {
		return db.sql("""
				select coalesce(string_agg(account || ' ' || amount_paise, ', ' order by account), 'empty')
				from payments.ledger_entry where order_id = ?
				""").param(order).query(String.class).single();
	}

	private String stallTotal() {
		return db.sql("""
				select coalesce(sum(orders) || ' orders, ' || sum(amount_paise) || ' paise', 'none')
				from payments.daily_total where tenant_id = ?
				""").param(stall).query(String.class).single();
	}
}
