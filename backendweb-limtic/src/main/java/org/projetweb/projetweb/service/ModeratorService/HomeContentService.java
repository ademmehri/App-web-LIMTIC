package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.dto.ModeratorDto.HomeContentDto;
import org.projetweb.projetweb.model.ModeratorModel.HomeContent;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.repository.ModeratorRepository.HomeContentRepository;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class HomeContentService {
    private final HomeContentRepository repository;
    private final AuditService audit;

    public HomeContentService(HomeContentRepository repository, AuditService audit) {
        this.repository = repository;
        this.audit = audit;
    }

    /** Page d'accueil : journalisée comme un paramètre du site (élément « accueil/{section} »). */
    static Map<String, Object> etat(HomeContent c) {
        return DonneesAudit.etat("sectionKey", c.getSectionKey(), "sectionTitle", c.getSectionTitle(),
                "content", c.getContent(), "displayOrder", c.getDisplayOrder(), "active", c.isActive());
    }

    @Transactional
    public HomeContent save(HomeContentDto dto) {
        HomeContent content = repository.findBySectionKey(dto.getSectionKey())
                .orElse(new HomeContent());
        Map<String, Object> avant = content.getId() == null ? null : etat(content);
        content.setSectionKey(dto.getSectionKey());
        content.setSectionTitle(dto.getSectionTitle());
        content.setContent(dto.getContent());
        content.setDisplayOrder(dto.getDisplayOrder());
        content.setActive(dto.isActive());
        HomeContent enregistre = repository.save(content);
        audit.enregistrer(EvenementAudit.de(avant == null ? ActionAudit.CREATION : ActionAudit.PARAMETRES,
                        TypeAudit.PARAMETRES, "accueil/" + enregistre.getSectionKey(),
                        "Page d'accueil : " + enregistre.getSectionKey())
                .avant(avant).apres(etat(enregistre)));
        return enregistre;
    }

    @Transactional
    public void delete(Long id) {
        HomeContent c = repository.findById(id).orElse(null);
        repository.deleteById(id);
        if (c != null) {
            audit.enregistrer(EvenementAudit.de(ActionAudit.SUPPRESSION, TypeAudit.PARAMETRES,
                    "accueil/" + c.getSectionKey(), "Page d'accueil : " + c.getSectionKey()).avant(etat(c)));
        }
    }

    public List<HomeContent> findAllActive() {
        return repository.findAll().stream()
                .filter(HomeContent::isActive)
                .collect(Collectors.toList());
    }
}
