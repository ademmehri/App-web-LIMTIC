package org.projetweb.projetweb.service.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.audit.ActionAudit;
import org.projetweb.projetweb.model.audit.AuditLog;
import org.projetweb.projetweb.model.audit.OrigineAudit;
import org.projetweb.projetweb.model.audit.TypeAudit;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.repository.audit.AuditLogRepository;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Écriture du journal : après le commit, jamais d'exception vers le métier, CIN masqué, aucun mot de passe,
 * utilisateur / IP / navigateur / origine renseignés.
 */
class AuditServiceTest {

    final AuditLogRepository repo = mock(AuditLogRepository.class);
    final List<AuditLog> ecrites = new ArrayList<>();
    final ObjectMapper json = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    final AuditService audit = new AuditService(repo, json, mock(PlatformTransactionManager.class), Optional.empty());

    static final Compte ADMIN = Compte.builder().id(2L).nom("Riahi").prenom("Salma").email("s.riahi@limtic.tn")
            .motDePasse("hash-secret").role(Role.ROLE_ADMIN).actif(true).build();

    AuditServiceTest() {
        when(repo.save(any())).thenAnswer(i -> {
            ecrites.add(i.getArgument(0));
            return i.getArgument(0);
        });
    }

    @AfterEach
    void nettoyer() {
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.clearSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }

    @Test
    void hors_transaction_l_entree_est_ecrite_immediatement_avec_l_utilisateur_connecte() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(ADMIN, null, ADMIN.getAuthorities()));

        audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, TypeAudit.DOCTORANT, 31L, "Meriem Toumi"));

        assertThat(ecrites).singleElement().satisfies(a -> {
            assertThat(a.getAuteurNom()).isEqualTo("Salma Riahi");
            assertThat(a.getEmail()).isEqualTo("s.riahi@limtic.tn");
            assertThat(a.getRole()).isEqualTo("ADMIN");
            assertThat(a.getCompteId()).isEqualTo(2L);
            assertThat(a.getElementId()).isEqualTo("31");
            assertThat(a.getOrigine()).isEqualTo(OrigineAudit.BACK_OFFICE);
            assertThat(a.getUid()).hasSize(36);
            assertThat(a.getDate()).isNotNull();
            assertThat(a.getRecherche()).isEqualTo("salma riahi s.riahi@limtic.tn meriem toumi");
        });
    }

    @Test
    void dans_une_transaction_l_entree_attend_le_commit() {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);

        audit.enregistrer(EvenementAudit.de(ActionAudit.CREATION, TypeAudit.PROJET, 4L, "Projet").par(ADMIN));
        assertThat(ecrites).isEmpty(); // une action annulée (rollback) n'est jamais journalisée

        List<TransactionSynchronization> s = TransactionSynchronizationManager.getSynchronizations();
        s.forEach(TransactionSynchronization::afterCommit);
        assertThat(ecrites).hasSize(1);
    }

    @Test
    void un_echec_du_journal_ne_remonte_jamais() {
        when(repo.save(any())).thenThrow(new IllegalStateException("base indisponible"));
        assertThatCode(() -> audit.enregistrer(EvenementAudit.de(ActionAudit.SUPPRESSION, TypeAudit.EVENEMENT, 1L, "x")))
                .doesNotThrowAnyException();
        // état impossible à sérialiser : l'entrée est écrite sans état
        doAnswer(i -> i.getArgument(0)).when(repo).save(any());
        Object circulaire = new Object() {
            public Object getMoi() { return this; }
        };
        assertThatCode(() -> audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, TypeAudit.EVENEMENT, 1L, "x")
                .apres(circulaire))).doesNotThrowAnyException();
        assertThatCode(() -> audit.enregistrer(null)).doesNotThrowAnyException();
    }

    @Test
    void cin_masque_et_mots_de_passe_jetons_retires_meme_imbriques() throws Exception {
        audit.enregistrer(EvenementAudit.de(ActionAudit.MODIFICATION, TypeAudit.CHERCHEUR, 7L, "Karim Ben Salah").par(ADMIN)
                .avant(Map.of("cin", "09871234", "email", "k@limtic.tn", "motDePasse", "secret1"))
                .apres(Map.of("cin", "09875678", "compte", Map.of("password", "x", "refreshToken", "t", "numeroCin", "12 345 678"),
                        "personnes", List.of(Map.of("cinChiffre", "abc01", "mdp", "y")))));

        AuditLog a = ecrites.get(0);
        assertThat(json.readTree(a.getAvant()).get("cin").asText()).isEqualTo("•••• 1234");
        assertThat(a.getAvant()).doesNotContain("secret1").doesNotContain("motDePasse");
        assertThat(json.readTree(a.getApres()).get("cin").asText()).isEqualTo("•••• 5678");
        assertThat(json.readTree(a.getApres()).at("/compte/numeroCin").asText()).isEqualTo("•••• 5678");
        assertThat(json.readTree(a.getApres()).at("/personnes/0/cinChiffre").asText()).isEqualTo("••••");
        assertThat(a.getApres()).doesNotContain("password").doesNotContain("refreshToken").doesNotContain("\"mdp\"");
        // le hash du compte de l'auteur n'apparaît nulle part
        assertThat(a.getAvant() + a.getApres()).doesNotContain("hash-secret");
    }

    @Test
    void ip_et_navigateur_lus_dans_la_requete() {
        MockHttpServletRequest r = new MockHttpServletRequest();
        r.setRemoteAddr("196.203.12.4");
        r.addHeader("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(r));

        audit.enregistrer(EvenementAudit.de(ActionAudit.CONNEXION, TypeAudit.COMPTE, 2L, "s.riahi@limtic.tn").par(ADMIN));

        assertThat(ecrites.get(0).getIp()).isEqualTo("196.203.12.4");
        assertThat(ecrites.get(0).getNavigateur()).isEqualTo("Firefox 132");
        assertThat(ecrites.get(0).getSysteme()).isEqualTo("Windows");
    }

    @Test
    void contexte_transmis_a_un_traitement_en_arriere_plan_avec_l_origine_import() {
        AuditService.Contexte ctx = new AuditService.Contexte("10.0.0.5", "Chrome 131", "macOS", OrigineAudit.IMPORT);
        audit.avec(ctx, () -> audit.enregistrer(EvenementAudit.de(ActionAudit.CREATION, TypeAudit.DOCTORANT, 9L, "Omar Feki").par(ADMIN)));
        audit.enregistrer(EvenementAudit.de(ActionAudit.CREATION, TypeAudit.DOCTORANT, 10L, "Rania Jebali").par(ADMIN));

        assertThat(ecrites.get(0).getOrigine()).isEqualTo(OrigineAudit.IMPORT);
        assertThat(ecrites.get(0).getIp()).isEqualTo("10.0.0.5");
        assertThat(ecrites.get(1).getOrigine()).isEqualTo(OrigineAudit.BACK_OFFICE); // contexte retiré après l'import
    }

    @Test
    void sans_utilisateur_l_action_est_attribuee_au_systeme() {
        audit.enregistrer(EvenementAudit.de(ActionAudit.RAPPORT, TypeAudit.RAPPORT, 2026, "Tâche planifiée"));
        assertThat(ecrites.get(0).getAuteurNom()).isEqualTo("Système");
        assertThat(ecrites.get(0).getRole()).isEqualTo("SYSTEME");
        assertThat(ecrites.get(0).getOrigine()).isEqualTo(OrigineAudit.SYSTEME);
    }

    @Test
    void une_suppression_marque_l_element_comme_supprime() {
        audit.enregistrer(EvenementAudit.de(ActionAudit.SUPPRESSION, TypeAudit.PUBLICATION, 12L, "Titre").par(ADMIN));
        verify(repo).marquerSupprime(TypeAudit.PUBLICATION, "12");
    }

    @Test
    void roles_du_journal() {
        assertThat(AuditService.role(Role.ROLE_DIRECTEUR)).isEqualTo("DIRECTEUR");
        assertThat(AuditService.role(Role.ROLE_MODERATEUR)).isEqualTo("CHERCHEUR");
        assertThat(AuditService.role(Role.ROLE_UTILISATEUR)).isEqualTo("UTILISATEUR");
        assertThat(AuditService.role((Compte) null)).isEqualTo("SYSTEME");
    }

    @Test
    void agent_utilisateur() {
        assertThat(AgentUtilisateur.analyser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                + "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70"))
                .isEqualTo(new AgentUtilisateur.Resultat("Edge 131", "macOS"));
        assertThat(AgentUtilisateur.analyser("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
                + "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"))
                .isEqualTo(new AgentUtilisateur.Resultat("Safari 18", "iPadOS"));
        assertThat(AgentUtilisateur.analyser("curl/8.4.0").navigateur()).isEqualTo("curl");
        assertThat(AgentUtilisateur.analyser(null)).isEqualTo(new AgentUtilisateur.Resultat(null, null));
    }
}
