package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.MembreDtos.EtablissementRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Etablissement;
import org.projetweb.projetweb.repository.EtablissementRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class EtablissementService {

    private final EtablissementRepository repository;

    @Transactional(readOnly = true)
    public List<Etablissement> lister() {
        return repository.findAll();
    }

    @Transactional(readOnly = true)
    public Etablissement obtenir(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Etablissement", id));
    }

    public Etablissement creer(EtablissementRequest r) {
        repository.findByNomIgnoreCase(r.nom().trim()).ifPresent(e -> {
            throw new IllegalArgumentException("Cet établissement existe déjà.");
        });
        return repository.save(Etablissement.builder()
                .nom(r.nom().trim())
                .universite(r.universite())
                .ville(r.ville())
                .build());
    }

    public Etablissement modifier(Long id, EtablissementRequest r) {
        Etablissement e = obtenir(id);
        repository.findByNomIgnoreCase(r.nom().trim())
                .filter(x -> !x.getId().equals(id))
                .ifPresent(x -> {
                    throw new IllegalArgumentException("Un autre établissement porte déjà ce nom.");
                });
        e.setNom(r.nom().trim());
        e.setUniversite(r.universite());
        e.setVille(r.ville());
        return repository.save(e);
    }

    public void supprimer(Long id) {
        repository.delete(obtenir(id));
        repository.flush(); // leve l'erreur ici si l'etablissement est utilise
    }
}