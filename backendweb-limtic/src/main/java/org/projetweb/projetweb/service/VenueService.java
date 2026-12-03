package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.ConferenceDto;
import org.projetweb.projetweb.dto.PublicationDtos.JournalDto;
import org.projetweb.projetweb.repository.ConferenceRepository;
import org.projetweb.projetweb.repository.JournalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

/** H-02 : autocomplétion des journaux et conférences (10 résultats maximum). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class VenueService {

    private final JournalRepository journalRepository;
    private final ConferenceRepository conferenceRepository;

    public List<JournalDto> rechercherJournaux(String q) {
        return journalRepository.findTop10ByNomContainingIgnoreCaseOrderByNomAsc(q == null ? "" : q.trim())
                .stream()
                .map(j -> new JournalDto(j.getId(), j.getNom(), j.getIssn(), j.getEditeur(),
                        j.getQuartile(), j.getImpactFactor(), j.getSnip(), j.getSourceClassement()))
                .collect(Collectors.toList());
    }

    public List<ConferenceDto> rechercherConferences(String q) {
        return conferenceRepository.findTop10ByNomContainingIgnoreCaseOrderByNomAsc(q == null ? "" : q.trim())
                .stream()
                .map(c -> new ConferenceDto(c.getId(), c.getNom(), c.getAcronyme(), c.getCoreRank(),
                        c.getIndexation(), c.getSourceClassement()))
                .collect(Collectors.toList());
    }
}
