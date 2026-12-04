package org.projetweb.projetweb.security;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Simple in-memory sliding-window rate limiter for auth and AI endpoints.
 */
@Service
public class RateLimitService {

    private final Map<String, Deque<Long>> attempts = new ConcurrentHashMap<>();

    /**
     * Checks if a request is allowed and records it if so.
     *
     * @return 0 if allowed, otherwise positive retry-after seconds.
     */
    public long checkAndRecord(String key, int maxRequests, long windowSeconds) {
        long now = Instant.now().getEpochSecond();
        long cutoff = now - windowSeconds;
        Deque<Long> deque = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() <= cutoff) {
                deque.pollFirst();
            }
            if (deque.size() >= maxRequests) {
                long oldest = deque.peekFirst();
                return Math.max(1L, (oldest + windowSeconds) - now);
            }
            deque.addLast(now);
            return 0L;
        }
    }

    /**
     * Checks if the key is currently blocked without recording a new attempt.
     */
    public long checkBlocked(String key, int maxRequests, long windowSeconds) {
        long now = Instant.now().getEpochSecond();
        long cutoff = now - windowSeconds;
        Deque<Long> deque = attempts.get(key);
        if (deque == null) return 0L;
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() <= cutoff) {
                deque.pollFirst();
            }
            if (deque.size() >= maxRequests) {
                long oldest = deque.peekFirst();
                return Math.max(1L, (oldest + windowSeconds) - now);
            }
            return 0L;
        }
    }

    public void recordFailure(String key, long windowSeconds) {
        long now = Instant.now().getEpochSecond();
        long cutoff = now - windowSeconds;
        Deque<Long> deque = attempts.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() <= cutoff) {
                deque.pollFirst();
            }
            deque.addLast(now);
        }
    }

    public void reset(String key) {
        attempts.remove(key);
    }
}
