package org.projetweb.projetweb.service.rapport;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.service.rapport.Rubriques.Rubrique;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * La configuration des rubriques du back est celle du front ({@code report-sections.config.ts}) : codes,
 * ordre, intitulés, groupes, source, origine des colonnes, colonnes, complétude et unités. Ignoré si le
 * dépôt du front n'est pas à côté du back.
 */
class RubriquesCoherenceTest {

    static final Path FRONT = Path.of("..", "webfront-limtic", "src", "app", "report", "report-sections.config.ts");

    @Test
    void ordre_f1_a_f18() {
        assertThat(Rubriques.toutes()).extracting(Rubrique::code)
                .containsExactly("F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", "F13",
                        "F14", "F15", "F16", "F17", "F18");
    }

    @Test
    void identique_a_la_configuration_du_front() throws Exception {
        assumeTrue(Files.exists(FRONT), "dépôt du front absent");
        String ts = Files.readString(FRONT, StandardCharsets.UTF_8);
        String liste = ts.substring(ts.indexOf("export const REPORT_SECTIONS"), ts.indexOf("export const SECTION_CONFIG"));
        Matcher debut = Pattern.compile("\\{\\s*code: '(F\\d+)'").matcher(liste);
        List<Integer> positions = new ArrayList<>();
        List<String> codes = new ArrayList<>();
        while (debut.find()) {
            positions.add(debut.start());
            codes.add(debut.group(1));
        }
        assertThat(codes).containsExactlyInAnyOrderElementsOf(Rubriques.ORDRE);

        for (int i = 0; i < codes.size(); i++) {
            String bloc = liste.substring(positions.get(i), i + 1 < positions.size() ? positions.get(i + 1) : liste.length());
            Rubrique r = Rubriques.exiger(codes.get(i));
            String c = r.code();
            assertThat(un(bloc, "titre: '([^']*)'")).as(c + " titre").isEqualTo(r.titre());
            assertThat(un(bloc, "titreCourt: '([^']*)'")).as(c + " titreCourt").isEqualTo(r.titreCourt());
            assertThat(un(bloc, "groupe: '(\\w+)'")).as(c + " groupe").isEqualTo(r.groupe().name());
            assertThat(un(bloc, "disposition: '(\\w+)'")).as(c + " disposition").isEqualTo(r.disposition().name());
            String entite = bloc.contains("source: saisie") ? null : un(bloc, "source: site\\('(\\w+)'");
            assertThat(entite).as(c + " source").isEqualTo(r.source().entity());
            if (entite != null) {
                assertThat(un(bloc, "source: site\\('\\w+', '[^']*', '[^']*', '([^']*)'")).as(c + " filtre")
                        .isEqualTo(r.source().filtre());
            }
            String colonnes = entre(bloc, "colonnes:", "] }");
            assertThat(un(colonnes, "origine: '([\\w-]+)'")).as(c + " origine").isEqualTo(r.origine());
            assertThat(tous(colonnes, "key: '(\\w+)'")).as(c + " colonnes")
                    .containsExactlyElementsOf(r.colonnes().stream().map(Rubriques.Colonne::key).toList());
            assertThat(tous(colonnes, "label: '([^']*)'")).as(c + " libellés")
                    .containsExactlyElementsOf(r.colonnes().stream().map(Rubriques.Colonne::label).toList());
            String completude = entre(bloc, "completude:", "],");
            assertThat(tous(completude, "cle: '(\\w+)'")).as(c + " complétude")
                    .containsExactlyElementsOf(r.completude().stream().map(Rubriques.Completude::cle).toList());
            assertThat(tous(completude, "message: '([^']*)'")).as(c + " messages")
                    .containsExactlyElementsOf(r.completude().stream().map(Rubriques.Completude::message).toList());
            Matcher u = Pattern.compile("unite: \\['([^']*)', '([^']*)'\\]").matcher(bloc);
            assertThat(u.find()).as(c + " unité").isTrue();
            assertThat(List.of(u.group(1), u.group(2))).as(c + " unité").containsExactly(r.uniteSingulier(), r.unitePluriel());
        }
    }

    static final Path REGLES = Path.of("..", "webfront-limtic", "src", "app", "report", "report-rules.ts");
    static final Path CONTROLES = Path.of("..", "webfront-limtic", "src", "app", "report", "report-checks.config.ts");

    @Test
    void recapitulatif_identique_au_front() throws Exception {
        assumeTrue(Files.exists(FRONT) && Files.exists(REGLES), "dépôt du front absent");
        String config = Files.readString(FRONT, StandardCharsets.UTF_8);
        String regles = Files.readString(REGLES, StandardCharsets.UTF_8);
        Matcher m = Pattern.compile("\\{ code: '([IV]+-\\d)', part: '(\\w+)', intitule: '([^']*)', key: '(\\w+)', "
                + "section: '(F\\d+)', origine: '([\\w-]+)' }").matcher(config);
        List<List<String>> front = new ArrayList<>();
        while (m.find()) front.add(List.of(m.group(1), m.group(2), m.group(3), m.group(4), m.group(5), m.group(6)));
        assertThat(front).containsExactlyElementsOf(org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif.TOUTES
                .stream().map(l -> List.of(l.code(), l.partie(), l.intitule(), l.cle(), l.section(), l.origine())).toList());
        for (var l : org.projetweb.projetweb.service.rapport.recapitulatif.LignesRecapitulatif.TOUTES) {
            assertThat(un(regles, "key: '" + l.cle() + "',[^}]*regle: '([^']*)'")).as(l.code() + " règle").isEqualTo(l.regle());
        }
    }

    @Test
    void controles_identiques_au_front() throws Exception {
        assumeTrue(Files.exists(CONTROLES), "dépôt du front absent");
        String ts = Files.readString(CONTROLES, StandardCharsets.UTF_8);
        Matcher m = Pattern.compile("code: '(\\w+)', niveau: '(\\w+)', sections: (\\[[^\\]]*\\]|[^,]+(?:\\([^)]*\\))?),").matcher(ts);
        List<String> codes = new ArrayList<>();
        var service = new org.projetweb.projetweb.service.rapport.controles.ControlesRapportService(List.of(
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.PageDeGarde(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.ChampObligatoire(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.Cin(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.PublicationAuteur(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.TheseEncadrant(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.ResumeLongueur(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.RubriqueVide(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.LignesSoumises(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.Doublon(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.BudgetDepasse(),
                new org.projetweb.projetweb.service.rapport.controles.ControleBilanChiffres(null),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.DoctoratDuree(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.DatesThese(),
                new org.projetweb.projetweb.service.rapport.controles.ControlesStandard.Variation()));
        while (m.find()) {
            codes.add(m.group(1));
            var c = service.controle(m.group(1)).orElseThrow(() -> new AssertionError("contrôle absent du back : " + m.group(1)));
            assertThat(c.niveau().name()).as(m.group(1) + " niveau").isEqualTo(m.group(2));
            if (m.group(3).startsWith("[")) {
                assertThat(tous(m.group(3), "'(F\\d+)'")).as(m.group(1) + " rubriques").containsExactlyElementsOf(c.sections());
            }
        }
        assertThat(codes).containsExactlyElementsOf(service.controles().stream().map(x -> x.code()).toList());
    }

    private static String un(String s, String regex) {
        Matcher m = Pattern.compile(regex).matcher(s);
        return m.find() ? m.group(1) : null;
    }

    private static List<String> tous(String s, String regex) {
        Matcher m = Pattern.compile(regex).matcher(s);
        List<String> out = new ArrayList<>();
        while (m.find()) out.add(m.group(1));
        return out;
    }

    private static String entre(String s, String debut, String fin) {
        int i = s.indexOf(debut);
        return s.substring(i, s.indexOf(fin, i) + fin.length());
    }
}
