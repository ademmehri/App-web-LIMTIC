package org.projetweb.projetweb.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.LaboratoirePresentation;
import org.projetweb.projetweb.repository.LaboratoirePresentationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class LaboratoirePresentationService {

    private final LaboratoirePresentationRepository repo;
    private final AuditService auditService;
    private final ObjectMapper mapper;

    public Map<String, Object> lire(boolean admin) {
        Map<String, Object> contenu = charger();
        if (!admin && contenu.get("temoignages") instanceof List<?> l) {
            List<Object> ok = new ArrayList<>();
            for (Object o : l) {
                if (o instanceof Map<?, ?> m && Boolean.TRUE.equals(m.get("accord"))) ok.add(o);
            }
            contenu.put("temoignages", ok);
        }
        return contenu;
    }

    @Transactional
    public Map<String, Object> enregistrer(Map<String, Object> donnees, Compte auteur) {
        LaboratoirePresentation p = repo.findById(1L).orElseGet(LaboratoirePresentation::new);
        try { p.setContenuJson(mapper.writeValueAsString(donnees)); }
        catch (Exception e) { throw new IllegalArgumentException("Contenu invalide."); }
        p.setUpdatedAt(LocalDateTime.now());
        repo.save(p);
        auditService.enregistrer(auteur, "MODIFICATION", "PARAMETRES", null,
                "Présentation du laboratoire", "groupe:laboratoire");
        return lire(true);
    }

    private Map<String, Object> charger() {
        String json = repo.findById(1L).map(LaboratoirePresentation::getContenuJson).orElse(null);
        if (json == null || json.isBlank()) return new LinkedHashMap<>();
        try { return mapper.readValue(json, new TypeReference<LinkedHashMap<String, Object>>() {}); }
        catch (Exception e) { return new LinkedHashMap<>(); }
    }
}
