package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.service.audit.AuditService;
import org.projetweb.projetweb.service.audit.DonneesAudit;
import org.projetweb.projetweb.service.audit.EvenementAudit;
import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.service.ProprieteContenuService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class NewsService {
    private final NewsRepository newsRepository;

    private final AuditService audit;

    public NewsService(NewsRepository newsRepository, AuditService audit) {
        this.newsRepository = newsRepository;
        this.audit = audit;
    }

    /** État journalisé d'une actualité (champs du formulaire). */
    static java.util.Map<String, Object> etat(News n) {
        return DonneesAudit.etat("title", n.getTitle(), "content", n.getContent(), "type", n.getType(),
                "published", n.isPublished(), "statut", n.getStatut());
    }

    private void journal(ActionAudit action, News n, Object avant, Object apres) {
        journal(action, n, avant, apres, null);
    }

    private void journal(ActionAudit action, News n, Object avant, Object apres, String motif) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.ACTUALITE, n.getId(), n.getTitle()).avant(avant).apres(apres)
                .motif(motif));
    }

    /**
     * Statut demandé par le formulaire ({@code published} : publier ou proposer). L'administration (admin,
     * directeur) publie directement ; un chercheur propose : l'actualité attend la validation (EN_ATTENTE).
     */
    static News.Statut statutDemande(boolean publier, Compte acteur) {
        if (!publier) return News.Statut.BROUILLON;
        return ProprieteContenuService.estStaff(acteur) ? News.Statut.PUBLIEE : News.Statut.EN_ATTENTE;
    }

    @Transactional
    public News create(NewsDto dto, Compte author) {
        News news = new News();
        news.setTitle(dto.getTitle());
        news.setContent(dto.getContent());
        news.setType(News.NewsType.valueOf(dto.getType()));
        news.setStatut(statutDemande(dto.isPublished(), author));
        news.setCreatedAt(LocalDateTime.now());
        news.setAuthor(author);
        News cree = newsRepository.save(news);
        journal(ActionAudit.CREATION, cree, null, etat(cree));
        return cree;
    }

    @Transactional
    public News update(Long id, NewsDto dto, Compte acteur) {
        News news = trouver(id);
        java.util.Map<String, Object> avant = etat(news);
        boolean etaitPubliee = news.isPublished();
        news.setTitle(dto.getTitle());
        news.setContent(dto.getContent());
        news.setType(News.NewsType.valueOf(dto.getType()));
        // Un chercheur qui modifie une actualité publiée la renvoie en validation.
        news.setStatut(statutDemande(dto.isPublished(), acteur));
        if (news.getStatut() != News.Statut.REJETEE) news.setMotifRejet(null);
        news.setUpdatedAt(LocalDateTime.now());
        News modifiee = newsRepository.save(news);
        // Publication d'une actualité jusque-là non publiée : validation.
        journal(!etaitPubliee && modifiee.isPublished() ? ActionAudit.VALIDATION : ActionAudit.MODIFICATION,
                modifiee, avant, etat(modifiee));
        return modifiee;
    }

    /** Validation par l'administration : l'actualité est publiée. */
    @Transactional
    public News valider(Long id, Compte validateur) {
        News news = trouver(id);
        java.util.Map<String, Object> avant = etat(news);
        news.setStatut(News.Statut.PUBLIEE);
        news.setMotifRejet(null);
        news.setValidePar(validateur);
        news.setDateValidation(LocalDateTime.now());
        News validee = newsRepository.save(news);
        journal(ActionAudit.VALIDATION, validee, avant, etat(validee));
        return validee;
    }

    /** Rejet motivé : l'auteur voit le motif, corrige et soumet de nouveau. */
    @Transactional
    public News rejeter(Long id, String motif, Compte validateur) {
        if (motif == null || motif.isBlank()) throw new IllegalArgumentException("Le motif du rejet est obligatoire.");
        News news = trouver(id);
        java.util.Map<String, Object> avant = etat(news);
        news.setStatut(News.Statut.REJETEE);
        news.setMotifRejet(motif.trim());
        news.setValidePar(validateur);
        news.setDateValidation(LocalDateTime.now());
        News rejetee = newsRepository.save(news);
        journal(ActionAudit.REJET, rejetee, avant, etat(rejetee), rejetee.getMotifRejet());
        return rejetee;
    }

    private News trouver(Long id) {
        return newsRepository.findById(id)
                .orElseThrow(() -> new org.projetweb.projetweb.exception.ResourceNotFoundException("Actualité", id));
    }

    @Transactional
    public void delete(Long id) {
        News n = newsRepository.findById(id).orElse(null);
        newsRepository.deleteById(id);
        if (n != null) journal(ActionAudit.SUPPRESSION, n, etat(n), null);
    }

    public List<News> findAll() {
        return newsRepository.findAll();
    }

    /**
     * Liste selon le lecteur : le public ne voit que les actualités publiées ; un chercheur, les publiées et
     * les siennes (avec leur statut et le motif d'un rejet) ; l'administration, toutes.
     */
    @Transactional(readOnly = true)
    public List<News> visiblesPar(Compte lecteur, News.Statut filtre) {
        java.util.stream.Stream<News> st = newsRepository.findAll().stream();
        if (lecteur == null || lecteur.getRole() == org.projetweb.projetweb.model.enums.Role.ROLE_UTILISATEUR) {
            st = st.filter(n -> n.getStatut() == News.Statut.PUBLIEE);
        } else if (!ProprieteContenuService.estStaff(lecteur)) {
            st = st.filter(n -> n.getStatut() == News.Statut.PUBLIEE
                    || (n.getAuthor() != null && java.util.Objects.equals(n.getAuthor().getId(), lecteur.getId())));
        }
        if (filtre != null) st = st.filter(n -> n.getStatut() == filtre);
        return st.toList();
    }
}