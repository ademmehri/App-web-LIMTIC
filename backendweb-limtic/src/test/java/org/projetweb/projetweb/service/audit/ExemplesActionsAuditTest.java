package org.projetweb.projetweb.service.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.projetweb.projetweb.dto.AuditDtos.AuditDtos.AuditFiltre;
import org.projetweb.projetweb.dto.AuthDtoss.CompteDto;
import org.projetweb.projetweb.dto.AuthDtoss.ConnexionRequest;
import org.projetweb.projetweb.dto.AuthDtoss.ModificationCompteRequest;
import org.projetweb.projetweb.dto.ModeratorDto.ProjectDto;
import org.projetweb.projetweb.dto.PublicationDtos.ChangerStatutRequest;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.RefreshToken;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.AuditLog;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.enums.StatutValidation;
import org.projetweb.projetweb.model.ModeratorModel.Project;
import org.projetweb.projetweb.model.rapport.CampagneRapport;
import org.projetweb.projetweb.model.rapport.EtapeCampagne;
import org.projetweb.projetweb.model.rapport.Ouvrage;
import org.projetweb.projetweb.repository.ChercheurRepository;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.ModeratorRepository.ProjectRepository;
import org.projetweb.projetweb.repository.PublicationRepository;
import org.projetweb.projetweb.repository.audit.AuditLogRepository;
import org.projetweb.projetweb.repository.rapport.CampagneRapportRepository;
import org.projetweb.projetweb.repository.rapport.EvenementLigneRepository;
import org.projetweb.projetweb.security.jwt.JwtService;
import org.projetweb.projetweb.security.limite.LimiteurConnexion;
import org.projetweb.projetweb.service.AuthService;
import org.projetweb.projetweb.service.CompteAdminService;
import org.projetweb.projetweb.service.MembreCsvService;
import org.projetweb.projetweb.service.PublicationService;
import org.projetweb.projetweb.service.WorkflowService;
import org.projetweb.projetweb.service.ModeratorService.ProjectService;
import org.projetweb.projetweb.service.rapport.GardeCampagne;
import org.projetweb.projetweb.service.rapport.HistoriqueLignes;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.projetweb.projetweb.service.site.JournalParametres;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.util.ReflectionTestUtils;

import jakarta.persistence.EntityManager;

import java.lang.reflect.Constructor;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Un exemple de chaque action journalisée, déclenché par le vrai service métier (dépendances simulées) :
 * l'entrée transmise au journal est vérifiée (action, type, élément, libellé, motif, état avant / après).
 */
class ExemplesActionsAuditTest {

    final AuditService audit = mock(AuditService.class);

    static final Compte ADMIN = compte(2L, "s.riahi@limtic.tn", Role.ROLE_ADMIN);
    static final Compte CHERCHEUR = compte(10L, "k.bensalah@limtic.tn", Role.ROLE_MODERATEUR);

    static Compte compte(Long id, String email, Role role) {
        return Compte.builder().id(id).nom("Nom" + id).prenom("Prenom").email(email).motDePasse("hash")
                .role(role).actif(true).build();
    }

    /** Dernière entrée transmise au journal. */
    EvenementAudit journalise() {
        ArgumentCaptor<EvenementAudit> c = ArgumentCaptor.forClass(EvenementAudit.class);
        verify(audit, atLeastOnce()).enregistrer(c.capture());
        return c.getValue();
    }

    /** Construit un service avec ses vraies classes fournies et des simulations pour le reste. */
    @SuppressWarnings("unchecked")
    static <T> T construire(Class<T> type, Object... reels) throws Exception {
        Constructor<?> k = type.getDeclaredConstructors()[0];
        for (Constructor<?> c : type.getDeclaredConstructors()) if (c.getParameterCount() > k.getParameterCount()) k = c;
        Object[] args = new Object[k.getParameterCount()];
        Class<?>[] p = k.getParameterTypes();
        for (int i = 0; i < p.length; i++) {
            Object choisi = null;
            for (Object r : reels) if (p[i].isInstance(r)) choisi = r;
            args[i] = choisi != null ? choisi : p[i] == Optional.class ? Optional.empty() : mock(p[i]);
        }
        k.setAccessible(true);
        return (T) k.newInstance(args);
    }

    // ─── CREATION ─────────────────────────────────────────────────────────

    @Test
    void creation_d_un_projet() throws Exception {
        ProjectRepository repo = mock(ProjectRepository.class);
        when(repo.save(any())).thenAnswer(i -> {
            Project p = i.getArgument(0);
            p.setId(8L);
            return p;
        });
        ProjectDto dto = new ProjectDto();
        dto.setTitle("Plateforme de données de santé");
        dto.setFunder("PRF");
        new ProjectService(repo, audit, mock(org.projetweb.projetweb.repository.ChercheurRepository.class), mock(org.projetweb.projetweb.repository.DoctorantRepository.class)).create(dto, CHERCHEUR);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.CREATION);
        assertThat(e.type()).isEqualTo(TypeAudit.PROJET);
        assertThat(e.elementId()).isEqualTo(8L);
        assertThat(e.libelle()).isEqualTo("Plateforme de données de santé");
        assertThat(e.avant()).isNull();
        assertThat((Map<String, Object>) e.apres()).containsEntry("funder", "PRF");
    }

    // ─── MODIFICATION (avant / après) ─────────────────────────────────────

    @Test
    void modification_d_un_compte_avec_etat_avant_et_apres() throws Exception {
        CompteRepository comptes = mock(CompteRepository.class);
        Compte cible = compte(4L, "l.haddad@isi.utm.tn", Role.ROLE_MODERATEUR);
        when(comptes.findById(4L)).thenReturn(Optional.of(cible));
        when(comptes.save(any())).thenAnswer(i -> i.getArgument(0));
        CompteAdminService service = construire(CompteAdminService.class, comptes, audit);

        service.modifier(4L, new ModificationCompteRequest("Haddad", "Leïla", "l.haddad@utm.tn"), ADMIN);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.MODIFICATION);
        assertThat(e.type()).isEqualTo(TypeAudit.COMPTE);
        assertThat(e.elementId()).isEqualTo(4L);
        assertThat(((CompteDto) e.avant()).email()).isEqualTo("l.haddad@isi.utm.tn");
        assertThat(((CompteDto) e.apres()).email()).isEqualTo("l.haddad@utm.tn");
    }

    // ─── SUPPRESSION ──────────────────────────────────────────────────────

    @Test
    void suppression_d_un_projet() {
        ProjectRepository repo = mock(ProjectRepository.class);
        Project p = new Project();
        p.setId(3L);
        p.setTitle("Vision par ordinateur pour l'agriculture");
        when(repo.findById(3L)).thenReturn(Optional.of(p));
        new ProjectService(repo, audit, mock(org.projetweb.projetweb.repository.ChercheurRepository.class), mock(org.projetweb.projetweb.repository.DoctorantRepository.class)).delete(3L);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.SUPPRESSION);
        assertThat(e.elementId()).isEqualTo(3L);
        assertThat(e.apres()).isNull();
        assertThat((Map<String, Object>) e.avant()).containsEntry("title", "Vision par ordinateur pour l'agriculture");
    }

    // ─── VALIDATION (workflow d'une ligne du rapport) ─────────────────────

    @Test
    void validation_d_une_ligne_du_rapport() {
        CampagneRapport campagne = new CampagneRapport();
        campagne.setAnnee(2026);
        campagne.setEtape(EtapeCampagne.SAISIE);
        CampagneRapportRepository campagnes = mock(CampagneRapportRepository.class);
        when(campagnes.findByAnnee(2026)).thenReturn(Optional.of(campagne));
        ChercheurRepository chercheurs = mock(ChercheurRepository.class);
        when(chercheurs.findByCompteId(anyLong())).thenReturn(Optional.empty());
        WorkflowService workflow = new WorkflowService(chercheurs, new GardeCampagne(campagnes),
                new HistoriqueLignes(mock(EvenementLigneRepository.class)), audit);
        Ouvrage o = new Ouvrage();
        ReflectionTestUtils.setField(o, "id", 5L);
        o.setAnneeReference(2026);
        o.setCreePar(CHERCHEUR.getEmail());
        o.setTitre("Apprentissage profond");
        o.setStatutValidation(StatutValidation.SOUMIS);
        EntityManager em = mock(EntityManager.class);
        when(em.find(Ouvrage.class, 5L)).thenReturn(o);
        ReflectionTestUtils.setField(workflow, "em", em);

        workflow.valider("ouvrages", 5L, ADMIN);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.VALIDATION);
        assertThat(e.type()).isEqualTo(TypeAudit.RAPPORT);
        assertThat(e.elementId()).isEqualTo("ouvrages-5"); // identifiant des lignes du rapport
        assertThat(e.acteur()).isSameAs(ADMIN);
        assertThat((Map<String, Object>) e.avant()).containsEntry("statut", "SOUMIS");
        assertThat((Map<String, Object>) e.apres()).containsEntry("statut", "VALIDE");
    }

    // ─── REJET (avec motif) ───────────────────────────────────────────────

    @Test
    void rejet_d_une_publication_avec_motif() throws Exception {
        PublicationRepository repo = mock(PublicationRepository.class);
        Publication p = Publication.builder().id(31L).titre("Federated learning under heterogeneous data")
                .statut(Publication.StatutPublication.EN_ATTENTE).compte(CHERCHEUR).build();
        when(repo.findById(31L)).thenReturn(Optional.of(p));
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        ChangerStatutRequest r = new ChangerStatutRequest();
        r.setStatut(Publication.StatutPublication.REJETEE);
        r.setMotif("Le PDF ne correspond pas à la publication déclarée");

        construire(PublicationService.class, repo, audit).changerStatut(31L, r);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.REJET);
        assertThat(e.type()).isEqualTo(TypeAudit.PUBLICATION);
        assertThat(e.motif()).isEqualTo("Le PDF ne correspond pas à la publication déclarée");
        assertThat((Map<String, Object>) e.apres()).containsEntry("statut", "REJETEE");
        assertThat(p.getMotifRejet()).as("motif visible par l'auteur (BUG-12)").isEqualTo("Le PDF ne correspond pas à la publication déclarée");

        r.setStatut(Publication.StatutPublication.PUBLIEE);
        r.setMotif(null);
        construire(PublicationService.class, repo, audit).changerStatut(31L, r);
        assertThat(journalise().action()).isEqualTo(ActionAudit.VALIDATION);
        assertThat(p.getMotifRejet()).as("motif effacé à la validation").isNull();
    }

    // ─── CONNEXION, CONNEXION_ECHOUEE, DECONNEXION ───────────────────────

    AuthService auth(AuthenticationManager am) throws Exception {
        JwtService jwt = mock(JwtService.class);
        when(jwt.generateToken(any())).thenReturn("jeton");
        org.projetweb.projetweb.service.RefreshTokenService refresh = mock(org.projetweb.projetweb.service.RefreshTokenService.class);
        when(refresh.creerRefreshToken(any())).thenReturn(RefreshToken.builder().token("r").build());
        return construire(AuthService.class, am, jwt, refresh, new LimiteurConnexion(5, 15), audit);
    }

    static ConnexionRequest requete(String email, String mdp) {
        ConnexionRequest r = new ConnexionRequest();
        r.setEmail(email);
        r.setMotDePasse(mdp);
        return r;
    }

    @Test
    void connexion_reussie() throws Exception {
        AuthenticationManager am = mock(AuthenticationManager.class);
        when(am.authenticate(any())).thenReturn(new UsernamePasswordAuthenticationToken(ADMIN, null, List.of()));
        auth(am).connecter(requete(ADMIN.getEmail(), "bon-mot-de-passe"), "196.203.12.4");

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.CONNEXION);
        assertThat(e.type()).isEqualTo(TypeAudit.COMPTE);
        assertThat(e.acteur()).isSameAs(ADMIN);
        assertThat(e.toString()).doesNotContain("bon-mot-de-passe");
    }

    @Test
    void connexion_refusee_sans_le_mot_de_passe() throws Exception {
        AuthenticationManager am = mock(AuthenticationManager.class);
        when(am.authenticate(any())).thenThrow(new BadCredentialsException("x"));
        assertThatThrownBy(() -> auth(am).connecter(requete("inconnu@x.tn", "essai-1234"), "1.1.1.1"))
                .isInstanceOf(BadCredentialsException.class);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.CONNEXION_ECHOUEE);
        assertThat(e.libelle()).isEqualTo("inconnu@x.tn");
        assertThat(e.motif()).isEqualTo("Identifiants invalides");
        assertThat(e.acteur()).isNull();
        assertThat(e.origine()).isEqualTo(OrigineAudit.BACK_OFFICE);
        assertThat(e.toString()).doesNotContain("essai-1234");
    }

    @Test
    void deconnexion() throws Exception {
        auth(mock(AuthenticationManager.class)).deconnecter(ADMIN);
        assertThat(journalise().action()).isEqualTo(ActionAudit.DECONNEXION);
    }

    // ─── EXPORT (journal exporté en CSV, lui-même journalisé) ─────────────

    @Test
    @SuppressWarnings("unchecked")
    void export_du_journal() {
        AuditLogRepository repo = mock(AuditLogRepository.class);
        AuditLog a = new AuditLog();
        a.setUid("u-1");
        a.setDate(Instant.parse("2026-11-19T09:12:00Z"));
        a.setAction(ActionAudit.MODIFICATION);
        a.setType(TypeAudit.DOCTORANT);
        a.setAuteurNom("Salma Riahi");
        a.setRole("ADMIN");
        a.setOrigine(OrigineAudit.BACK_OFFICE);
        a.setIp("196.203.12.4");
        when(repo.findAll(any(Specification.class), any(Pageable.class))).thenReturn(new PageImpl<>(List.of(a)));
        ConsultationAuditService service = new ConsultationAuditService(repo, new ObjectMapper(), audit);

        byte[] csv = service.exporter(new AuditFiltre(null, "MODIFICATION", null, null, null, null, null, null, null), ADMIN);

        assertThat(new String(csv, java.nio.charset.StandardCharsets.UTF_8))
                .contains("2026-11-19T10:12+01:00;MODIFICATION;Salma Riahi").contains("196.203.12.4");
        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.EXPORT);
        assertThat(e.type()).isEqualTo(TypeAudit.AUDIT);
        assertThat(e.libelle()).isEqualTo("Journal d'audit (1 lignes)");
    }

    // ─── TELECHARGEMENT, GENERATION, RAPPORT (journal du rapport) ─────────

    @Test
    void telechargement_d_un_fichier_du_rapport() {
        new JournalRapport(audit).enregistrer("TELECHARGEMENT", 2026, "LIMTIC_Rapport_activite_2026_v3_final.pdf",
                ADMIN, null, false);
        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.TELECHARGEMENT);
        assertThat(e.type()).isEqualTo(TypeAudit.RAPPORT);
        assertThat(e.elementId()).isEqualTo(2026);
        assertThat(e.libelle()).isEqualTo("Rapport d'activité 2026 · Téléchargement · LIMTIC_Rapport_activite_2026_v3_final.pdf");
    }

    @Test
    void generation_d_une_version() {
        new JournalRapport(audit).enregistrer("GENERATION", 2026, "v3 [DOCX, PDF]", ADMIN, null, false);
        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.GENERATION);
        assertThat(e.libelle()).contains("Génération · v3 [DOCX, PDF]");
    }

    @Test
    void passage_d_etape_force_de_la_campagne() {
        new JournalRapport(audit).enregistrer("ETAPE_REVUE", 2026, "campagne", ADMIN, "Délai dépassé", true);
        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.RAPPORT);
        assertThat(e.libelle()).isEqualTo("Rapport d'activité 2026 · Campagne : étape REVUE");
        assertThat(e.motif()).isEqualTo("Passage forcé : Délai dépassé");
    }

    @Test
    void les_actions_d_une_ligne_ne_sont_pas_journalisees_deux_fois() {
        new JournalRapport(audit).enregistrer("LIGNE_VALIDE", 2026, "ouvrages-5", ADMIN, null, false);
        verify(audit, never()).enregistrer(any()); // déjà journalisée par le WorkflowService
    }

    // ─── IMPORT (import CSV d'Iheb, origine IMPORT) ───────────────────────

    @Test
    void import_csv() throws Exception {
        when(audit.capturer()).thenReturn(null);
        when(audit.avec(any(AuditService.Contexte.class), any(java.util.function.Supplier.class)))
                .thenAnswer(i -> ((java.util.function.Supplier<?>) i.getArgument(1)).get());
        MembreCsvService csv = construire(MembreCsvService.class, audit);
        // en-têtes du modèle et une ligne incomplète (rejetée par les services simulés)
        byte[] fichier = (new String(csv.modele("cadres"), java.nio.charset.StandardCharsets.UTF_8) + "Sassi;Hela\r\n")
                .getBytes(java.nio.charset.StandardCharsets.UTF_8);

        csv.importer("cadres", fichier);

        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.IMPORT);
        assertThat(e.type()).isEqualTo(TypeAudit.CADRE);
        assertThat(e.origine()).isEqualTo(OrigineAudit.IMPORT);
        assertThat(e.lignes()).isEqualTo(1);
        assertThat(e.libelle()).startsWith("Import CSV de cadres : ").endsWith("doublon(s)");
    }

    // ─── PARAMETRES ───────────────────────────────────────────────────────

    @Test
    void modification_des_parametres_du_site() {
        new JournalParametres(audit).enregistrer(JournalParametres.Action.MODIFICATION, "contact", ADMIN, null,
                Map.of("telephone", "+216 71 000 000"), Map.of("telephone", "+216 71 111 111"));
        EvenementAudit e = journalise();
        assertThat(e.action()).isEqualTo(ActionAudit.PARAMETRES);
        assertThat(e.type()).isEqualTo(TypeAudit.PARAMETRES);
        assertThat(e.elementId()).isEqualTo("contact");
        assertThat(e.libelle()).isEqualTo("Coordonnées du laboratoire");
        assertThat(e.avant()).isNotNull();
    }

    /** Chaque action de l'énumération a un exemple ci-dessus. */
    @Test
    void toutes_les_actions_ont_un_exemple() {
        assertThat(ActionAudit.values()).containsExactlyInAnyOrder(ActionAudit.CREATION, ActionAudit.MODIFICATION,
                ActionAudit.SUPPRESSION, ActionAudit.VALIDATION, ActionAudit.REJET, ActionAudit.CONNEXION,
                ActionAudit.EXPORT, ActionAudit.TELECHARGEMENT, ActionAudit.IMPORT, ActionAudit.RAPPORT,
                ActionAudit.GENERATION, ActionAudit.PARAMETRES, ActionAudit.CONNEXION_ECHOUEE, ActionAudit.DECONNEXION);
    }
}
