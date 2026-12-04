package org.projetweb.projetweb.service.rapport.generation;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.projetweb.projetweb.dto.RapportDtos.FichiersDtos.*;
import org.projetweb.projetweb.exception.RegleRapportException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.enums.Role;
import org.projetweb.projetweb.model.rapport.*;
import org.projetweb.projetweb.repository.rapport.RapportGenereRepository;
import org.projetweb.projetweb.repository.rapport.RapportVersionRepository;
import org.projetweb.projetweb.repository.rapport.TelechargementRapportRepository;
import org.projetweb.projetweb.service.rapport.CampagneService;
import org.projetweb.projetweb.service.rapport.JournalRapport;
import org.projetweb.projetweb.service.rapport.Rubriques;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Génération : version finale et CIN réservés, numéros, fichiers et SHA-256, ZIP, annulation, PDF signé, archivage. */
class GenerationServiceTest {

    static final Compte ADMIN = Compte.builder().id(2L).nom("Admin").prenom("A").email("admin@limtic.tn").role(Role.ROLE_ADMIN).actif(true).build();
    static final Compte DIRECTEUR = Compte.builder().id(3L).nom("Haddad").prenom("Leïla").email("dir@limtic.tn").role(Role.ROLE_DIRECTEUR).actif(true).build();

    @TempDir Path dossier;
    final Map<Long, RapportVersion> versionsEnBase = new LinkedHashMap<>();
    final Map<Long, RapportGenere> fichiersEnBase = new LinkedHashMap<>();
    final AtomicLong ids = new AtomicLong(1);
    final CampagneRapport campagne = new CampagneRapport();
    long bloquants = 0;
    GenerationService service;
    GenerationAsynchrone asynchrone;
    RapportVersionRepository versions;

    @BeforeEach
    void preparer() {
        campagne.setAnnee(2026);
        campagne.setEtape(EtapeCampagne.SAISIE);
        versions = mock(RapportVersionRepository.class);
        when(versions.save(any())).thenAnswer(i -> {
            RapportVersion v = i.getArgument(0);
            if (v.getId() == null) v.setId(ids.getAndIncrement());
            versionsEnBase.put(v.getId(), v);
            return v;
        });
        when(versions.findById(anyLong())).thenAnswer(i -> Optional.ofNullable(versionsEnBase.get(i.<Long>getArgument(0))));
        when(versions.dernierNumero(anyInt())).thenAnswer(i -> versionsEnBase.values().stream()
                .mapToInt(RapportVersion::getNumero).max().orElse(0));
        when(versions.findByAnneeOrderByNumeroDesc(anyInt())).thenAnswer(i -> versionsEnBase.values().stream()
                .sorted(Comparator.comparing(RapportVersion::getNumero).reversed()).toList());
        doAnswer(i -> versionsEnBase.remove(i.<RapportVersion>getArgument(0).getId())).when(versions).delete(any());

        RapportGenereRepository fichiers = mock(RapportGenereRepository.class);
        when(fichiers.save(any())).thenAnswer(i -> {
            RapportGenere f = i.getArgument(0);
            if (f.getId() == null) f.setId(ids.getAndIncrement());
            fichiersEnBase.put(f.getId(), f);
            return f;
        });
        when(fichiers.findByVersionIdOrderByIdAsc(anyLong())).thenAnswer(i -> fichiersEnBase.values().stream()
                .filter(f -> f.getVersion().getId().equals(i.getArgument(0))).toList());
        doAnswer(i -> fichiersEnBase.remove(i.<RapportGenere>getArgument(0).getId())).when(fichiers).delete(any());

        StockageRapports stockage = new StockageRapports(dossier.toString(), fichiers);
        GenerateurPdf pdf = new GenerateurPdf(new GenerateurPdfOpenPdf(), "");
        ReflectionTestUtils.setField(pdf, "soffice", Optional.empty()); // OpenPDF, même si LibreOffice est installé
        asynchrone = new GenerationAsynchrone(new GenerateurWord(), new GenerateurExcel(), pdf, stockage, versions, fichiers);

        CampagneService campagnes = mock(CampagneService.class);
        when(campagnes.etat(anyInt(), any())).thenAnswer(i -> new CampagneService.Etat(campagne, Map.of(), List.of(), null, bloquants));
        ConstructeurDocument constructeur = mock(ConstructeurDocument.class);
        when(constructeur.construire(anyInt(), anyBoolean(), anyBoolean(), any()))
                .thenAnswer(i -> document(i.getArgument(1), i.getArgument(2)));
        service = new GenerationService(campagnes, constructeur, asynchrone, versions, fichiers,
                mock(TelechargementRapportRepository.class), stockage, new JournalRapport(), mock(PlatformTransactionManager.class));
    }

    static DonneesDocument document(boolean finale, boolean avecCin) {
        List<DonneesDocument.Rubrique> r = Rubriques.toutes().stream().filter(x -> !x.code().equals("F1"))
                .map(x -> new DonneesDocument.Rubrique(x.code(), ConstructeurDocument.numero(x.code()), x.titre(), false,
                        x.colonnes(), x.code().equals("F4") ? List.of(Map.of("nom", "Slim Haddad", "cin", avecCin ? "91000001" : "•••• 0001"))
                        : List.<Map<String, String>>of())).toList();
        return new DonneesDocument(2026, finale, avecCin, LocalDateTime.now(), "Test", Map.of("acronyme", "LIMTIC"),
                null, r, List.of(), List.of());
    }

    @Test
    void version_finale_refusee_hors_revue_ou_avec_bloquant() {
        GenerationRequest finale = new GenerationRequest(List.of("DOCX"), true, false);
        assertThatThrownBy(() -> service.lancer(2026, finale, ADMIN))
                .isInstanceOf(RegleRapportException.class).hasFieldOrPropertyWithValue("code", "VERSION_FINALE_REFUSEE")
                .hasMessageContaining("revue ou clôturée");
        campagne.setEtape(EtapeCampagne.REVUE);
        bloquants = 2;
        assertThatThrownBy(() -> service.lancer(2026, finale, ADMIN)).hasMessageContaining("2 contrôle(s) bloquant(s)");
        bloquants = 0;
        service.lancer(2026, finale, ADMIN);
        assertThat(versionsEnBase.values()).singleElement()
                .satisfies(v -> assertThat(v.getNature()).isEqualTo(RapportVersion.Nature.FINALE));
    }

    @Test
    void version_avec_cin_reservee_au_directeur() {
        GenerationRequest avecCin = new GenerationRequest(List.of("DOCX"), false, true);
        assertThatThrownBy(() -> service.lancer(2026, avecCin, ADMIN)).isInstanceOf(AccessDeniedException.class);
        TacheCree t = service.lancer(2026, avecCin, DIRECTEUR);
        assertThat(service.tache(t.tacheId(), DIRECTEUR).fichiers().get(0).nom())
                .isEqualTo("LIMTIC_Rapport_activite_2026_v1_provisoire_avec_CIN.docx");
        assertThatThrownBy(() -> service.tache(t.tacheId(), ADMIN)).isInstanceOf(AccessDeniedException.class);
        assertThat(service.versions(2026, ADMIN)).isEmpty(); // versions avec CIN : directeur seulement
        assertThat(service.versions(2026, DIRECTEUR)).hasSize(1);
    }

    @Test
    void quatre_formats_produits_avec_empreinte_et_numero_de_version() throws Exception {
        TacheCree t = service.lancer(2026, new GenerationRequest(List.of("zip", "XLSX", "PDF", "DOCX"), false, false), ADMIN);
        Tache tache = service.tache(t.tacheId(), ADMIN);
        assertThat(tache.etat()).isEqualTo("TERMINEE");
        assertThat(tache.fichiers()).extracting(FichierTache::nom).containsExactly(
                "LIMTIC_Rapport_activite_2026_v1_provisoire.docx", "LIMTIC_Rapport_activite_2026_v1_provisoire.pdf",
                "LIMTIC_Rapport_activite_2026_v1_provisoire.xlsx", "LIMTIC_Rapport_activite_2026_v1_provisoire.zip");
        assertThat(tache.fichiers()).allSatisfy(f -> {
            assertThat(f.etat()).isEqualTo("PRET");
            assertThat(f.progression()).isEqualTo(100);
        });
        assertThat(tache.fichiers().get(1).moteur()).isEqualTo(GenerateurPdf.OPENPDF);

        for (RapportGenere f : fichiersEnBase.values()) {
            byte[] contenu = Files.readAllBytes(Path.of(f.getChemin()));
            assertThat(f.getSha256()).hasSize(64).isEqualTo(StockageRapports.sha256(contenu));
            assertThat(f.getTaille()).isEqualTo(contenu.length);
        }
        RapportGenere zip = fichiersEnBase.values().stream().filter(f -> f.getFormat() == RapportGenere.Format.ZIP).findFirst().orElseThrow();
        List<String> entrees = new ArrayList<>();
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(Files.readAllBytes(Path.of(zip.getChemin()))))) {
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) entrees.add(e.getName());
        }
        assertThat(entrees).containsExactly("LIMTIC_Rapport_activite_2026_v1_provisoire.docx",
                "LIMTIC_Rapport_activite_2026_v1_provisoire.pdf", "LIMTIC_Rapport_activite_2026_v1_provisoire.xlsx");

        TacheCree t2 = service.lancer(2026, new GenerationRequest(List.of("DOCX"), false, false), ADMIN);
        assertThat(service.tache(t2.tacheId(), ADMIN).fichiers().get(0).nom()).isEqualTo("LIMTIC_Rapport_activite_2026_v2_provisoire.docx");
        assertThat(service.versionsDetail(2026, ADMIN)).extracting(VersionDetail::numero).containsExactly(2, 1);
    }

    @Test
    void format_inconnu_refuse() {
        assertThatThrownBy(() -> service.lancer(2026, new GenerationRequest(List.of("ODT"), false, false), ADMIN))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("DOCX, PDF, XLSX, ZIP");
    }

    @Test
    void annulation_ne_conserve_rien() {
        RapportVersion v = new RapportVersion();
        v.setAnnee(2026);
        v.setNumero(1);
        v.setNature(RapportVersion.Nature.PROVISOIRE);
        v.setDate(LocalDateTime.now());
        versions.save(v);
        TacheGeneration t = new TacheGeneration(2026, v.getId(), "admin@limtic.tn", document(false, false), "LIMTIC_x",
                List.of(RapportGenere.Format.DOCX, RapportGenere.Format.XLSX));
        t.annulee = true;
        asynchrone.executerMaintenant(t, List.of(RapportGenere.Format.DOCX, RapportGenere.Format.XLSX));
        assertThat(t.dto().etat()).isEqualTo("ANNULEE");
        assertThat(versionsEnBase).isEmpty();
        assertThat(fichiersEnBase).isEmpty();
    }

    @Test
    void pdf_signe_sur_version_finale_seulement_et_archivage() {
        service.lancer(2026, new GenerationRequest(List.of("DOCX"), false, false), ADMIN);
        long provisoire = versionsEnBase.keySet().iterator().next();
        MockMultipartFile pdf = new MockMultipartFile("fichier", "signe.pdf", "application/pdf", "%PDF-1.7 contenu".getBytes());
        assertThatThrownBy(() -> service.deposerSigne(provisoire, pdf, DIRECTEUR)).hasFieldOrPropertyWithValue("code", "VERSION_NON_FINALE");
        assertThat(service.archiver(provisoire, ADMIN).archivee()).isTrue();

        campagne.setEtape(EtapeCampagne.CLOTUREE);
        service.lancer(2026, new GenerationRequest(List.of("DOCX"), true, false), ADMIN);
        long finale = versionsEnBase.values().stream().filter(v -> v.getNature() == RapportVersion.Nature.FINALE)
                .findFirst().orElseThrow().getId();
        MockMultipartFile word = new MockMultipartFile("fichier", "signe.pdf", "application/pdf", "PK\u0003\u0004".getBytes());
        assertThatThrownBy(() -> service.deposerSigne(finale, word, DIRECTEUR)).hasMessage("Seul un fichier PDF est accepté.");
        VersionDetail d = service.deposerSigne(finale, pdf, DIRECTEUR);
        assertThat(d.signe()).isNotNull();
        assertThat(d.signe().sha256()).isEqualTo(StockageRapports.sha256("%PDF-1.7 contenu".getBytes()));
        assertThat(d.fichiers()).hasSize(1); // le PDF signé n'est pas compté parmi les fichiers générés
        assertThatThrownBy(() -> service.archiver(finale, ADMIN)).hasFieldOrPropertyWithValue("code", "VERSION_FINALE");
    }
}
