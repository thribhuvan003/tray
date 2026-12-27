package app.tray.payments.settlement;

import app.tray.payments.outbox.OutboxRelay;
import java.util.List;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.stereotype.Component;
import org.springframework.util.backoff.ExponentialBackOff;

/** Adds each payment to its stall's total for the day, once, however often Kafka delivers it. */
@Component
class Settlement {

	private final JdbcClient db;

	Settlement(JdbcClient db) {
		this.db = db;
	}

	/** Never skip a payment: keep trying until the database answers. */
	@Bean
	static CommonErrorHandler retryForever() {
		ExponentialBackOff wait = new ExponentialBackOff(500, 2);
		wait.setMaxInterval(10_000);
		return new DefaultErrorHandler(wait);
	}

	@KafkaListener(topics = OutboxRelay.TOPIC)
	void add(List<ConsumerRecord<String, String>> records) {
		String batch = "[" + String.join(",", records.stream().map(ConsumerRecord::value).toList()) + "]";
		// One statement, so the "already counted" check and the total commit together.
		db.sql("""
				with message as (
				  select distinct on (payment_id) *
				  from json_to_recordset(?::json)
				    as m (payment_id text, tenant_id uuid, amount_paise bigint, day date)
				), counted as (
				  insert into payments.settled_payment (payment_id)
				  select payment_id from message order by payment_id
				  on conflict do nothing
				  returning payment_id
				)
				insert into payments.daily_total as total (tenant_id, day, orders, amount_paise)
				select tenant_id, day, count(*), sum(amount_paise)
				from message join counted using (payment_id)
				group by tenant_id, day
				order by tenant_id, day
				on conflict (tenant_id, day) do update set
				  orders = total.orders + excluded.orders,
				  amount_paise = total.amount_paise + excluded.amount_paise
				""").param(batch).update();
	}
}
