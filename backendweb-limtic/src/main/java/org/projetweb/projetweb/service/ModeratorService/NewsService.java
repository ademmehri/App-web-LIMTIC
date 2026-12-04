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
                "published", n.isPublished());
    }

    private void journal(ActionAudit action, News n, Object avant, Object apres) {
        audit.enregistrer(EvenementAudit.de(action, TypeAudit.ACTUALITE, n.getId(), n.getTitle()).avant(avant).apres(apres));
    }

    @Transactional
    public News create(NewsDto dto, Compte author) {
        News news = new News();
        news.setTitle(dto.getTitle());
        news.setContent(dto.getContent());
        news.setType(News.NewsType.valueOf(dto.getType()));
        news.setPublished(dto.isPublished());
        news.setCreatedAt(LocalDateTime.now());
        news.setAuthor(author);
        News cree = newsRepository.save(news);
        journal(ActionAudit.CREATION, cree, null, etat(cree));
        return cree;
    }

    @Transactional
    public News update(Long id, NewsDto dto) {
        News news = newsRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("News not found"));
        java.util.Map<String, Object> avant = etat(news);
        boolean etaitPubliee = news.isPublished();
        news.setTitle(dto.getTitle());
        news.setContent(dto.getContent());
        news.setType(News.NewsType.valueOf(dto.getType()));
        news.setPublished(dto.isPublished());
        news.setUpdatedAt(LocalDateTime.now());
        News modifiee = newsRepository.save(news);
        // Publication d'une actualité jusque-là non publiée : validation.
        journal(!etaitPubliee && modifiee.isPublished() ? ActionAudit.VALIDATION : ActionAudit.MODIFICATION,
                modifiee, avant, etat(modifiee));
        return modifiee;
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
}