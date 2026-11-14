package org.projetweb.projetweb.controller;


import org.projetweb.projetweb.service.ChatService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import lombok.RequiredArgsConstructor;

import java.util.Map;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    /**
     * POST /api/chat/message
     * Réponse complète (non-streaming) — fallback
     */
    @PostMapping("/message")
    public ResponseEntity<Map<String, String>> message(
            @RequestBody Map<String, String> body) {

        String sessionId   = body.getOrDefault("sessionId", "default");
        String userMessage = body.get("message");

        if (userMessage == null || userMessage.isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Message vide"));
        }

        String response = chatService.chat(sessionId, userMessage);
        return ResponseEntity.ok(Map.of("response", response));
    }

    /**
     * POST /api/chat/stream
     * Streaming SSE — token par token comme ChatGPT
     * Le frontend reçoit les tokens en temps réel via EventSource
     */
    @PostMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<String> stream(@RequestBody Map<String, String> body) {
        String sessionId   = body.getOrDefault("sessionId", "default");
        String userMessage = body.get("message");

        if (userMessage == null || userMessage.isBlank()) {
            return Flux.just("[ERREUR] Message vide");
        }

        return chatService.chatStream(sessionId, userMessage);
    }

    /**
     * DELETE /api/chat/session/{sessionId}
     * Réinitialise la conversation
     */
    @DeleteMapping("/session/{sessionId}")
    public ResponseEntity<Map<String, String>> reset(
            @PathVariable String sessionId) {
        chatService.resetSession(sessionId);
        return ResponseEntity.ok(Map.of("message", "Session réinitialisée"));
    }
}
