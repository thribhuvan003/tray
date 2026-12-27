package app.tray.payments.capture;

import app.tray.payments.PaymentsProperties;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

/** Threads that work through saved events. Row locks keep them, and other servers, off the same event. */
@Component
class CaptureWorkers implements SmartLifecycle {

	private static final Logger log = LoggerFactory.getLogger(CaptureWorkers.class);

	private final CaptureService captures;
	private final int count;
	private final List<Thread> threads = new ArrayList<>();
	private volatile boolean running;

	CaptureWorkers(CaptureService captures, PaymentsProperties properties) {
		this.captures = captures;
		this.count = properties.workers();
	}

	@Override
	public void start() {
		running = true;
		for (int i = 1; i <= count; i++) {
			threads.add(Thread.ofPlatform().name("capture-" + i).start(this::work));
		}
	}

	private void work() {
		while (running) {
			try {
				if (captures.processBatch() == 0) {
					Thread.sleep(100);
				}
			} catch (InterruptedException e) {
				return;
			} catch (RuntimeException e) {
				log.error("capture worker failed, trying again in a second", e);
				pause();
			}
		}
	}

	private void pause() {
		try {
			Thread.sleep(1000);
		} catch (InterruptedException e) {
			running = false;
		}
	}

	@Override
	public void stop() {
		running = false;
		for (Thread thread : threads) {
			try {
				thread.join(5000);
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
			}
		}
		threads.clear();
	}

	@Override
	public boolean isRunning() {
		return running;
	}
}
