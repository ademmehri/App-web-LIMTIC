package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.model.RegleIndexation;
import org.projetweb.projetweb.model.enums.Indexation;
import org.projetweb.projetweb.repository.RegleIndexationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/** H-04 : table configurable indexation -> « publication impactée ». */
@Service
@RequiredArgsConstructor
public class ReglesIndexationService {

    private final RegleIndexationRepository repository;

    /** Une entrée par valeur d'Indexation (false si aucune règle n'est enregistrée). */
    @Transactional(readOnly = true)
    public Map<Indexation, Boolean> regles() {
        Map<Indexation, Boolean> m = new EnumMap<>(Indexation.class);
        for (Indexation i : Indexation.values()) {
            m.put(i, false);
        }
        for (RegleIndexation r : repository.findAll()) {
            m.put(r.getIndexation(), r.isImpactee());
        }
        return m;
    }

    @Transactional(readOnly = true)
    public Set<Indexation> impactees() {
        Set<Indexation> s = EnumSet.noneOf(Indexation.class);
        regles().forEach((i, impactee) -> {
            if (Boolean.TRUE.equals(impactee)) {
                s.add(i);
            }
        });
        return s;
    }

    @Transactional
    public Map<Indexation, Boolean> mettreAJour(Map<Indexation, Boolean> nouvelles) {
        for (Map.Entry<Indexation, Boolean> e : nouvelles.entrySet()) {
            if (e.getKey() == null || e.getValue() == null) {
                throw new IllegalArgumentException("Règle invalide : indexation et valeur sont obligatoires.");
            }
            RegleIndexation r = repository.findByIndexation(e.getKey())
                    .orElseGet(() -> RegleIndexation.builder().indexation(e.getKey()).build());
            r.setImpactee(e.getValue());
            repository.save(r);
        }
        return regles();
    }
}
