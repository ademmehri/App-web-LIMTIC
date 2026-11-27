package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.DomaineDtos.CreationDomaineRequest;
import org.projetweb.projetweb.dto.DomaineDtos.ModificationDomaineRequest;
import org.projetweb.projetweb.model.Chercheur;
import org.projetweb.projetweb.model.Domaine;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.DomaineRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class DomaineService {

    private final DomaineRepository domaineRepository;
    private final ChercheurRepository chercheurRepository;

    public Domaine creerDomaine(CreationDomaineRequest request) {
        if (domaineRepository.existsByNom(request.getNom())) {
            throw new IllegalArgumentException("Un domaine avec ce nom existe déjà.");
        }

        Domaine domaine = Domaine.builder()
                .nom(request.getNom())
                .description(request.getDescription())
                .descriptionPourClassement(request.getDescriptionPourClassement())
                .responsables(chargerResponsables(request.getResponsableIds()))
                .build();

        return domaineRepository.save(domaine);
    }

    public Optional<Domaine> obtenirDomaine(Long id) {
        return domaineRepository.findById(id);
    }

    public List<Domaine> listerDomaines() {
        return domaineRepository.findAll();
    }

    public Domaine modifierDomaine(Long id, ModificationDomaineRequest request) {
        return domaineRepository.findById(id).map(domaine -> {
            if (request.getNom() != null && !request.getNom().isBlank()) {
                if (!request.getNom().equals(domaine.getNom()) &&
                        domaineRepository.existsByNom(request.getNom())) {
                    throw new IllegalArgumentException("Ce nom de domaine est déjà utilisé.");
                }
                domaine.setNom(request.getNom());
            }
            if (request.getDescription() != null && !request.getDescription().isBlank()) {
                domaine.setDescription(request.getDescription());
            }
            if (request.getDescriptionPourClassement() != null
                    && !request.getDescriptionPourClassement().isBlank()) {
                domaine.setDescriptionPourClassement(request.getDescriptionPourClassement());
            }
            if (request.getResponsableIds() != null) {
                domaine.setResponsables(chargerResponsables(request.getResponsableIds()));
            }
            return domaineRepository.save(domaine);
        }).orElseThrow(() -> new IllegalArgumentException("Domaine non trouvé avec l'ID : " + id));
    }

    public void supprimerDomaine(Long id) {
        if (!domaineRepository.existsById(id)) {
            throw new IllegalArgumentException("Domaine non trouvé avec l'ID : " + id);
        }
        domaineRepository.deleteById(id);
    }

    public List<Domaine> obtenirDomainesParIds(List<Long> ids) {
        return domaineRepository.findAllById(ids);
    }

    public List<Domaine> search(String searchTerm) {
        if (searchTerm == null || searchTerm.isBlank()) {
            throw new IllegalArgumentException("Le terme de recherche ne peut pas être vide.");
        }
        return domaineRepository.findByNomContainingIgnoreCase(searchTerm);
    }

    private List<Chercheur> chargerResponsables(List<Long> ids) {
        if (ids == null || ids.isEmpty()) return new ArrayList<>();
        List<Chercheur> trouves = chercheurRepository.findAllById(ids);
        if (trouves.size() != ids.size()) {
            throw new IllegalArgumentException("Un ou plusieurs responsables sont introuvables.");
        }
        return new ArrayList<>(trouves);
    }
}