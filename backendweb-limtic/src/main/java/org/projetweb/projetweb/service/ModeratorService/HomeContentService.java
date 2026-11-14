package org.projetweb.projetweb.service.ModeratorService;

import org.projetweb.projetweb.dto.ModeratorDto.HomeContentDto;
import org.projetweb.projetweb.model.ModeratorModel.HomeContent;
import org.projetweb.projetweb.repository.ModeratorRepository.HomeContentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class HomeContentService {
    private final HomeContentRepository repository;

    public HomeContentService(HomeContentRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public HomeContent save(HomeContentDto dto) {
        HomeContent content = repository.findBySectionKey(dto.getSectionKey())
                .orElse(new HomeContent());
        content.setSectionKey(dto.getSectionKey());
        content.setSectionTitle(dto.getSectionTitle());
        content.setContent(dto.getContent());
        content.setDisplayOrder(dto.getDisplayOrder());
        content.setActive(dto.isActive());
        return repository.save(content);
    }

    @Transactional
    public void delete(Long id) {
        repository.deleteById(id);
    }

    public List<HomeContent> findAllActive() {
        return repository.findAll().stream()
                .filter(HomeContent::isActive)
                .collect(Collectors.toList());
    }
}
