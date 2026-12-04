package org.projetweb.projetweb.service.site;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.projetweb.projetweb.model.Compte;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.projetweb.projetweb.model.site.Parametre;
import org.projetweb.projetweb.repository.site.ParametreRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Optional;
import java.util.function.Supplier;

/** Lecture et écriture des groupes de paramètres (JSON par clé). Un groupe illisible prend sa valeur par défaut. */
@Component
public class ParametreStore {

    private static final Logger log = LoggerFactory.getLogger(ParametreStore.class);

    public static final String IDENTITE = "identite";
    public static final String LOGOS = "logos";
    public static final String CONTACT = "contact";
    public static final String SEO = "seo";
    public static final String CONSERVATION = "conservationMessagesMois";
    public static final String LABORATOIRE = "laboratoire";
    public static final String DIRECTEUR = "directeur";
    public static final String COMPLEMENTS_LEGAUX = "legal.complements";

    private final ParametreRepository repository;
    private final ObjectMapper objectMapper;

    public ParametreStore(ParametreRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public <T> Optional<T> lire(String cle, Class<T> type) {
        return repository.findById(cle).flatMap(p -> {
            try {
                return Optional.ofNullable(objectMapper.readValue(p.getValeur(), type));
            } catch (JsonProcessingException e) {
                log.warn("Paramètre « {} » illisible, valeur par défaut utilisée : {}", cle, e.getOriginalMessage());
                return Optional.empty();
            }
        });
    }

    public <T> T lire(String cle, Class<T> type, Supplier<T> defaut) {
        return lire(cle, type).orElseGet(defaut);
    }

    public void ecrire(String cle, Object valeur, Compte auteur) {
        Parametre p = repository.findById(cle).orElseGet(() -> new Parametre(cle));
        try {
            p.setValeur(objectMapper.writeValueAsString(valeur));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Paramètre « " + cle + " » impossible à enregistrer.", e);
        }
        p.setModifieLe(Instant.now());
        p.setModifiePar(auteur == null ? "systeme" : auteur.getEmail());
        repository.save(p);
    }
}
