package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.model.Etablissement;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.projetweb.projetweb.repository.EtablissementRepository;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class ReferentielResolver {

    private final EtablissementRepository etablissementRepository;
    private final ChercheurRepository chercheurRepository;
    private final DomaineRepository domaineRepository;

    public Etablissement etablissement(Long id) {
        if (id == null) return null;
        return etablissementRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Etablissement", id));
    }

    public Domaine axe(Long id) {
        if (id == null) return null;
        return domaineRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Axe", id));
    }

    public List<Chercheur> chercheurs(List<Long> ids, String libelle) {
        Set<Long> uniques = new LinkedHashSet<>(ids);
        List<Chercheur> trouves = chercheurRepository.findAllById(uniques);
        if (trouves.size() != uniques.size()) {
            throw new IllegalArgumentException("Un ou plusieurs " + libelle + " sont introuvables.");
        }
        return new ArrayList<>(trouves);
    }
}