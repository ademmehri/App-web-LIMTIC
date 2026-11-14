package org.projetweb.projetweb.service.ModeratorService;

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
    public News update(Long id, NewsDto dto) {
        News news = newsRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("News not found"));
        news.setTitle(dto.getTitle());
        news.setContent(dto.getContent());
        news.setType(News.NewsType.valueOf(dto.getType()));
        news.setPublished(dto.isPublished());
        news.setUpdatedAt(LocalDateTime.now());
        return newsRepository.save(news);
    }

    @Transactional
    public void delete(Long id) {
        newsRepository.deleteById(id);
    }

    public List<News> findAll() {
        return newsRepository.findAll();
    }
}