package app.tray.payments.outbox;

import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.apache.kafka.clients.admin.NewTopic;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends saved messages to Kafka and deletes them once Kafka confirms.
 * A crash in between sends a message twice, never zero times. The reader ignores repeats.
 */
@Component
public class OutboxRelay {

	public static final String TOPIC = "payments.captured";
	private static final Logger log = LoggerFactory.getLogger(OutboxRelay.class);
	private static final int BATCH = 500;

	private final JdbcClient db;
	private final TransactionTemplate tx;
	private final KafkaTemplate<String, String> kafka;

	OutboxRelay(JdbcClient db, TransactionTemplate tx, KafkaTemplate<String, String> kafka) {
		this.db = db;
		this.tx = tx;
		this.kafka = kafka;
	}

	record Message(long id, String key, String payload) {
	}

	@Bean
	static NewTopic capturedTopic() {
		return TopicBuilder.name(TOPIC).partitions(3).replicas(1).build();
	}

	@Scheduled(fixedDelay = 100)
	void relay() {
		try {
			while (tx.execute(status -> sendBatch()) == BATCH) {
				// More is waiting.
			}
		} catch (RuntimeException e) {
			log.warn("could not send to Kafka, will retry: {}", e.getMessage());
		}
	}

	private int sendBatch() {
		List<Message> messages = db.sql("""
				select id, key, payload from payments.outbox order by id limit ? for update skip locked
				""").param(BATCH).query(Message.class).list();
		if (messages.isEmpty()) {
			return 0;
		}
		CompletableFuture<?>[] sent = messages.stream()
				.map(m -> kafka.send(TOPIC, m.key(), m.payload()))
				.toArray(CompletableFuture[]::new);
		CompletableFuture.allOf(sent).orTimeout(15, TimeUnit.SECONDS).join();
		db.sql("delete from payments.outbox where id = any(?)")
				.param(messages.stream().map(Message::id).toArray(Long[]::new)).update();
		return messages.size();
	}
}
