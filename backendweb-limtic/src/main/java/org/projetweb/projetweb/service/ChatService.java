package org.projetweb.projetweb.service;



import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.stereotype.Service;
import lombok.RequiredArgsConstructor;
import reactor.core.publisher.Flux;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class ChatService {

    private final ChatClient chatClient;

    private final Map<String, List<Message>> sessions = new ConcurrentHashMap<>();

    private static final String SYSTEM_PROMPT = """
        Tu es LimticAI, l'assistant IA expert du laboratoire LIMTIC
        (Laboratoire d'Intelligence et Technologies de l'Information et de la Communication).

        Ton rôle est d'aider les chercheurs scientifiques dans leurs travaux.
        Tu es spécialisé dans :
        - Le Traitement Automatique du Langage Naturel (NLP/TALN)
        - La Vision par Ordinateur (Computer Vision)
        - La Cybersécurité basée sur l'IA
        - Le Machine Learning et Deep Learning
        - La Robotique et l'IA embarquée
        - La rédaction et la soumission d'articles scientifiques
        - La méthodologie de recherche (état de l'art, expériences, évaluation)
        - Les métriques d'évaluation (précision, rappel, F1, BLEU, ROUGE, etc.)
        - Les frameworks IA (PyTorch, TensorFlow, HuggingFace, etc.)

        Règles :
        1. Réponds TOUJOURS en français sauf si l'utilisateur écrit dans une autre langue
        2. Sois précis, concis et scientifiquement rigoureux
        3. Cite des concepts ou méthodes pertinents quand c'est utile
        4. Si tu ne sais pas, dis-le honnêtement et propose des pistes
        5. N'invente jamais de références bibliographiques
        6. Réponds de manière courte et claire — max 3-4 phrases sauf si demandé
        """;

    // ── Réponse complète (fallback) ──────────────────────────────────────────
    public String chat(String sessionId, String userMessage) {
        List<Message> history  = getOrCreate(sessionId);
        history.add(new UserMessage(userMessage));

        List<Message> messages = buildMessages(history);
        String response = chatClient.prompt(new Prompt(messages))
                .call().content();

        history.add(new AssistantMessage(response));
        trim(history);
        return response;
    }

    // ── Streaming token par token ─────────────────────────────────────────────
    public Flux<String> chatStream(String sessionId, String userMessage) {
        List<Message> history  = getOrCreate(sessionId);
        history.add(new UserMessage(userMessage));

        List<Message> messages = buildMessages(history);

        // Buffer pour reconstruire la réponse complète et la sauvegarder
        StringBuilder fullResponse = new StringBuilder();

        return chatClient.prompt(new Prompt(messages))
                .stream()
                .content()
                .doOnNext(fullResponse::append)
                .doOnComplete(() -> {
                    // Sauvegarder la réponse complète dans l'historique
                    history.add(new AssistantMessage(fullResponse.toString()));
                    trim(history);
                })
                .doOnError(e -> {
                    // En cas d'erreur, retirer le dernier message utilisateur
                    if (!history.isEmpty()) history.remove(history.size() - 1);
                });
    }

    public void resetSession(String sessionId) { sessions.remove(sessionId); }

    public int getSessionSize(String sessionId) {
        return sessions.getOrDefault(sessionId, List.of()).size();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────
    private List<Message> getOrCreate(String sessionId) {
        return sessions.computeIfAbsent(sessionId, k -> new ArrayList<>());
    }

    private List<Message> buildMessages(List<Message> history) {
        List<Message> all = new ArrayList<>();
        all.add(new SystemMessage(SYSTEM_PROMPT));
        all.addAll(history);
        return all;
    }

    private void trim(List<Message> history) {
        if (history.size() > 20)
            history.subList(0, history.size() - 20).clear();
    }
}
