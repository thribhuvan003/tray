package app.tray.payments.audit;

import java.util.Map;
import org.springframework.boot.actuate.endpoint.annotation.Endpoint;
import org.springframework.boot.actuate.endpoint.annotation.ReadOperation;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** GET /actuator/audit: is any money missing, doubled or unbalanced? */
@Component
@Endpoint(id = "audit")
class AuditEndpoint {

	private final JdbcClient db;

	AuditEndpoint(JdbcClient db) {
		this.db = db;
	}

	@ReadOperation
	Map<String, Object> audit() {
		return db.sql("select * from payments.audit").query().singleRow();
	}
}
