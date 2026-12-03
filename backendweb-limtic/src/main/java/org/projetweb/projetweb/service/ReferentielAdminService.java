package org.projetweb.projetweb.service;

import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.dto.PublicationDtos.ConferenceDto;
import org.projetweb.projetweb.dto.PublicationDtos.JournalDto;
import org.projetweb.projetweb.dto.PublicationDtos.PageResponse;
import org.projetweb.projetweb.dto.ReferentielDtos.ConferenceRequest;
import org.projetweb.projetweb.dto.ReferentielDtos.JournalRequest;
import org.projetweb.projetweb.exception.ResourceNotFoundException;
import org.projetweb.projetweb.model.Conference;
import org.projetweb.projetweb.model.Journal;
import org.projetweb.projetweb.repository.ConferenceRepository;
import org.projetweb.projetweb.repository.JournalRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.stream.Collectors;

/**
 * H-02 : administration des journaux et conférences (nom, ISSN, éditeur, quartile, IF, SNIP, classement CORE).
 * Les publications gardent leur propre copie du classement : modifier un journal n'altère pas
 * les publications déjà saisies. Un journal ou une conférence utilisé(e) ne peut pas être supprimé(e).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ReferentielAdminService {

    private static final int TAILLE_MAX = 100;

    private final JournalRepository journalRepository;
    private final ConferenceRepository conferenceRepository;
    private final PublicationRepository publicationRepository;

    // ─── Journaux ────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public PageResponse<JournalDto> listerJournaux(String q, int page, int size) {
        Pageable pageable = pageable(page, size);
        Page<Journal> r = StringUtils.hasText(q)
                ? journalRepository.findByNomContainingIgnoreCaseOrIssnContainingIgnoreCase(q.trim(), q.trim(), pageable)
                : journalRepository.findAll(pageable);
        return new PageResponse<>(r.getContent().stream().map(ReferentielAdminService::versDto).collect(Collectors.toList()),
                r.getNumber(), r.getSize(), r.getTotalElements(), r.getTotalPages());
    }

    public JournalDto creerJournal(JournalRequest req) {
        String nom = req.nom().trim();
        if (journalRepository.findByNomIgnoreCase(nom).isPresent()) {
            throw new IllegalArgumentException("Un journal portant ce nom existe déjà : " + nom);
        }
        Journal j = new Journal();
        appliquer(j, req);
        return versDto(journalRepository.save(j));
    }

    public JournalDto modifierJournal(Long id, JournalRequest req) {
        Journal j = journalRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Journal", id));
        if (journalRepository.existsByNomIgnoreCaseAndIdNot(req.nom().trim(), id)) {
            throw new IllegalArgumentException("Un autre journal porte déjà ce nom : " + req.nom().trim());
        }
        appliquer(j, req);
        return versDto(journalRepository.save(j));
    }

    public void supprimerJournal(Long id) {
        Journal j = journalRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Journal", id));
        long n = publicationRepository.countByJournalId(id);
        if (n > 0) {
            throw new IllegalArgumentException("Ce journal est utilisé par " + n
                    + " publication(s) : modifiez-les avant de le supprimer.");
        }
        journalRepository.delete(j);
    }

    private void appliquer(Journal j, JournalRequest r) {
        j.setNom(r.nom().trim());
        j.setIssn(ReferentielImportService.premierIssn(r.issn()));
        if (StringUtils.hasText(r.issn()) && j.getIssn() == null) {
            throw new IllegalArgumentException("ISSN invalide (attendu : 8 caractères, ex. 0018-9219).");
        }
        j.setEditeur(blancEnNull(r.editeur()));
        j.setQuartile(r.quartile());
        j.setImpactFactor(r.impactFactor());
        j.setSnip(r.snip());
        j.setSourceClassement(blancEnNull(r.sourceClassement()));
    }

    // ─── Conférences ─────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public PageResponse<ConferenceDto> listerConferences(String q, int page, int size) {
        Pageable pageable = pageable(page, size);
        Page<Conference> r = StringUtils.hasText(q)
                ? conferenceRepository.findByNomContainingIgnoreCaseOrAcronymeContainingIgnoreCase(q.trim(), q.trim(), pageable)
                : conferenceRepository.findAll(pageable);
        return new PageResponse<>(r.getContent().stream().map(ReferentielAdminService::versDto).collect(Collectors.toList()),
                r.getNumber(), r.getSize(), r.getTotalElements(), r.getTotalPages());
    }

    public ConferenceDto creerConference(ConferenceRequest req) {
        String nom = req.nom().trim();
        if (conferenceRepository.findByNomIgnoreCase(nom).isPresent()) {
            throw new IllegalArgumentException("Une conférence portant ce nom existe déjà : " + nom);
        }
        Conference c = new Conference();
        appliquer(c, req);
        return versDto(conferenceRepository.save(c));
    }

    public ConferenceDto modifierConference(Long id, ConferenceRequest req) {
        Conference c = conferenceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Conférence", id));
        if (conferenceRepository.existsByNomIgnoreCaseAndIdNot(req.nom().trim(), id)) {
            throw new IllegalArgumentException("Une autre conférence porte déjà ce nom : " + req.nom().trim());
        }
        appliquer(c, req);
        return versDto(conferenceRepository.save(c));
    }

    public void supprimerConference(Long id) {
        Conference c = conferenceRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Conférence", id));
        long n = publicationRepository.countByConferenceId(id);
        if (n > 0) {
            throw new IllegalArgumentException("Cette conférence est utilisée par " + n
                    + " publication(s) : modifiez-les avant de la supprimer.");
        }
        conferenceRepository.delete(c);
    }

    private void appliquer(Conference c, ConferenceRequest r) {
        c.setNom(r.nom().trim());
        c.setAcronyme(blancEnNull(r.acronyme()));
        c.setCoreRank(r.coreRank());
        c.setIndexation(r.indexation());
        c.setSourceClassement(blancEnNull(r.sourceClassement()));
    }

    // ─── Utilitaires ─────────────────────────────────────────────────────────

    private static Pageable pageable(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), TAILLE_MAX), Sort.by("nom").ascending());
    }

    private static String blancEnNull(String s) {
        return StringUtils.hasText(s) ? s.trim() : null;
    }

    private static JournalDto versDto(Journal j) {
        return new JournalDto(j.getId(), j.getNom(), j.getIssn(), j.getEditeur(), j.getQuartile(),
                j.getImpactFactor(), j.getSnip(), j.getSourceClassement());
    }

    private static ConferenceDto versDto(Conference c) {
        return new ConferenceDto(c.getId(), c.getNom(), c.getAcronyme(), c.getCoreRank(),
                c.getIndexation(), c.getSourceClassement());
    }
}
