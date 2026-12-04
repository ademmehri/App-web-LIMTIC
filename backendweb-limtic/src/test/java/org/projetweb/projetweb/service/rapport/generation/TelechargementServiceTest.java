package org.projetweb.projetweb.service.rapport.generation;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.LienSigne;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.RapportGenere;
import org.projetweb.projetweb.model.rapport.TelechargementRapport;
import org.projetweb.projetweb.repository.CompteRepository;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.projetweb.projetweb.repository.rapport.TelechargementRapportRepository;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.util.UriComponentsBuilder;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Lien signé HMAC : valable 10 minutes, propre au compte, falsification refusée, CIN réservé au directeur. */
class TelechargementServiceTest {

    static final Compte ADMIN = GenerationServiceTest.ADMIN;
    static final Compte DIRECTEUR = GenerationServiceTest.DIRECTEUR;
    static final Compte CHERCHEUR = Compte.builder().id(10L).email("c@limtic.tn").role(Role.ROLE_MODERATEUR).actif(true).build();

    @TempDir Path dossier;
    final List<TelechargementRapport> historique = new ArrayList<>();
    final Instant maintenant = Instant.parse("2026-11-27T10:00:00Z");
    RapportGenere sansCin, avecCin;
    RapportGenereRepository fichiers;
    TelechargementRapportRepository telechargements;
    CompteRepository comptes;

    @BeforeEach
    void preparer() throws Exception {
        sansCin = fichier(1L, false);
        avecCin = fichier(2L, true);
        fichiers = mock(RapportGenereRepository.class);
        when(fichiers.findById(1L)).thenReturn(Optional.of(sansCin));
        when(fichiers.findById(2L)).thenReturn(Optional.of(avecCin));
        telechargements = mock(TelechargementRapportRepository.class);
        when(telechargements.save(any())).thenAnswer(i -> {
            historique.add(i.getArgument(0));
            return i.getArgument(0);
        });
        comptes = mock(CompteRepository.class);
        Map<Long, Compte> parId = Map.of(2L, ADMIN, 3L, DIRECTEUR, 10L, CHERCHEUR);
        when(comptes.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(parId.get(i.<Long>getArgument(0))));
    }

    RapportGenere fichier(long id, boolean cin) throws Exception {
        RapportGenere f = new RapportGenere();
        f.setId(id);
        f.setAnnee(2026);
        f.setNom("rapport-" + id + ".docx");
        f.setAvecCin(cin);
        Path p = dossier.resolve(f.getNom());
        Files.writeString(p, "contenu");
        f.setChemin(p.toString());
        return f;
    }

    TelechargementService service(Instant a) {
        return new TelechargementService(fichiers, telechargements, comptes, new JournalRapport(),
                "c2VjcmV0LWRlLXRlc3QtcG91ci1sZXMtamV0b25zLWp3dA==", "http://api.test/", Clock.fixed(a, ZoneOffset.UTC));
    }

    static Map<String, String> parametres(String url) {
        var q = UriComponentsBuilder.fromUriString(url).build().getQueryParams();
        return Map.of("u", q.getFirst("u"), "exp", q.getFirst("exp"), "sig", q.getFirst("sig"));
    }

    @Test
    void lien_valable_dix_minutes_et_telechargement_enregistre() {
        LienSigne l = service(maintenant).lien(1L, ADMIN);
        assertThat(l.url()).startsWith("http://api.test/api/report/files/1/contenu?u=2&exp=");
        Map<String, String> p = parametres(l.url());
        long exp = Long.parseLong(p.get("exp"));
        assertThat(exp - maintenant.getEpochSecond()).isEqualTo(600);

        var c = service(maintenant.plusSeconds(599)).ouvrir(1L, 2L, exp, p.get("sig"));
        assertThat(c.chemin()).isEqualTo(Path.of(sansCin.getChemin()));
        assertThat(historique).singleElement().satisfies(t -> assertThat(t.getParEmail()).isEqualTo("admin@limtic.tn"));

        assertThatThrownBy(() -> service(maintenant.plusSeconds(601)).ouvrir(1L, 2L, exp, p.get("sig")))
                .isInstanceOf(AccessDeniedException.class).hasMessageContaining("expiré");
    }

    @Test
    void lien_falsifie_refuse() {
        Map<String, String> p = parametres(service(maintenant).lien(1L, ADMIN).url());
        long exp = Long.parseLong(p.get("exp"));
        TelechargementService s = service(maintenant);
        assertThatThrownBy(() -> s.ouvrir(2L, 2L, exp, p.get("sig"))).hasMessageContaining("invalide"); // autre fichier
        assertThatThrownBy(() -> s.ouvrir(1L, 3L, exp, p.get("sig"))).hasMessageContaining("invalide"); // autre compte
        assertThatThrownBy(() -> s.ouvrir(1L, 2L, exp + 3600, p.get("sig"))).hasMessageContaining("invalide"); // échéance prolongée
        assertThatThrownBy(() -> s.ouvrir(1L, 2L, exp, "abc")).hasMessageContaining("invalide");
        assertThat(historique).isEmpty();
    }

    @Test
    void droits_selon_le_role() {
        TelechargementService s = service(maintenant);
        assertThatThrownBy(() -> s.lien(1L, CHERCHEUR)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> s.lien(2L, ADMIN)).isInstanceOf(AccessDeniedException.class).hasMessageContaining("directeur");
        assertThat(s.lien(2L, DIRECTEUR).url()).contains("/files/2/contenu?u=3");
    }
}
