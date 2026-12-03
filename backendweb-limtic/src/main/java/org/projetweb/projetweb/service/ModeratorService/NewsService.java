package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.dto.ModeratorDto.NewsDto;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.ModeratorModel.News;
import org.projetweb.projetweb.repository.ModeratorRepository.NewsRepository;
import org.projetweb.projetweb.security.AdminAccess;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class NewsService {
    private final NewsRepository newsRepository;

    public NewsService(NewsRepository newsRepository) {
        this.newsRepository = newsRepository;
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
        return newsRepository.save(news);
    }

    @Transactional
    public News update(Long id, NewsDto dto, Compte caller) {
        News news = newsRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("News not found"));
        verifierPropriete(news, caller);
        news.setTitle(dto.getTitle());
        news.setContent(dto.getContent());
        news.setType(News.NewsType.valueOf(dto.getType()));
        news.setPublished(dto.isPublished());
        news.setUpdatedAt(LocalDateTime.now());
        return newsRepository.save(news);
    }

    @Transactional
    public void delete(Long id, Compte caller) {
        News news = newsRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("News not found"));
        verifierPropriete(news, caller);
        newsRepository.deleteById(id);
    }

    private void verifierPropriete(News news, Compte caller) {
        if (AdminAccess.isAdminOrDirecteur(caller)) return;
        if (caller == null || news.getAuthor() == null || !news.getAuthor().getId().equals(caller.getId())) {
            throw new AccessDeniedException("Vous ne pouvez modifier ou supprimer que vos propres actualités.");
        }
    }

    public List<News> findAll() {
        return newsRepository.findAll();
    }
}