package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationFiltre;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** H-07 : exports BibTeX et CSV de la liste filtrée (mêmes filtres que /search, sans pagination). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PublicationExportService {

    /** Plafond de sécurité : au-delà, l'export est tronqué (le laboratoire compte quelques centaines de publications). */
    static final int MAX_PUBLICATIONS = 5000;

    private final PublicationRepository publicationRepository;
    private final ReglesIndexationService reglesIndexationService;

    public String bibtex(PublicationFiltre filtre, boolean admin) {
        return BibtexFormatter.formater(charger(filtre, admin));
    }

    public String csv(PublicationFiltre filtre, boolean admin) {
        return CsvFormatter.formater(charger(filtre, admin), reglesIndexationService.regles());
    }

    private List<Publication> charger(PublicationFiltre filtre, boolean admin) {
        filtre.restreindre(admin);
        Specification<Publication> spec =
                PublicationSpecifications.depuisFiltre(filtre, reglesIndexationService.impactees());
        Sort tri = Sort.by(Sort.Direction.DESC, "anneePublication").and(Sort.by(Sort.Direction.ASC, "titre"));
        return publicationRepository.findAll(spec, PageRequest.of(0, MAX_PUBLICATIONS, tri)).getContent();
    }
}
