package org.projetweb.projetweb.service;

import org.junit.jupiter.api.Test;
import org.projetweb.projetweb.model.AuteurPublication;
import org.projetweb.projetweb.model.Conference;
import org.projetweb.projetweb.model.Journal;
import org.projetweb.projetweb.model.Publication;
import org.projetweb.projetweb.model.enums.TypePublication;

import java.util.HashSet;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class BibtexFormatterTest {

    private static AuteurPublication externe(int ordre, String nom, String prenom) {
        AuteurPublication a = new AuteurPublication();
        a.setOrdre(ordre);
        a.setNomExterne(nom);
        a.setPrenomExterne(prenom);
        return a;
    }

    private static Publication article() {
        Publication p = Publication.builder().titre("Deep learning & 3D faces").anneePublication(2024).build();
        p.setTypePublication(TypePublication.ARTICLE_JOURNAL);
        p.setJournal(Journal.builder().nom("IEEE TPAMI").issn("0162-8828").build());
        p.setVolume("46");
        p.setNumero("3");
        p.setPages("100-115");
        p.setDoi("10.1109/abc_2024");
        p.getAuteurs().add(externe(1, "Ben Ali", "Sami"));
        p.getAuteurs().add(externe(2, "Dupont", "Marie"));
        p.getMotsCles().add("vision");
        return p;
    }

    @Test
    void articleDeJournal() {
        String bib = BibtexFormatter.formater(List.of(article()));
        assertThat(bib).startsWith("@article{BenAli2024deep,");
        assertThat(bib).contains("author = {Ben Ali, Sami and Dupont, Marie}");
        assertThat(bib).contains("title = {Deep learning \\& 3D faces}");
        assertThat(bib).contains("journal = {IEEE TPAMI}");
        assertThat(bib).contains("volume = {46}").contains("number = {3}");
        assertThat(bib).contains("pages = {100--115}");
        assertThat(bib).contains("doi = {10.1109/abc_2024}");   // DOI non échappé
        assertThat(bib).contains("keywords = {vision}");
    }

    @Test
    void conferenceInternationale() {
        Publication p = article();
        p.setTypePublication(TypePublication.CONF_INTERNATIONALE);
        p.setJournal(null);
        p.setConference(Conference.builder().nom("ICPR 2024").build());
        p.setLieu("Kolkata");
        p.setPays("Inde");
        String bib = BibtexFormatter.formater(List.of(p));
        assertThat(bib).startsWith("@inproceedings{");
        assertThat(bib).contains("booktitle = {ICPR 2024}").contains("address = {Kolkata, Inde}");
    }

    @Test
    void chapitreEtRapportTechnique() {
        Publication c = article();
        c.setTypePublication(TypePublication.CHAPITRE);
        c.setEditeur("Springer");
        assertThat(BibtexFormatter.formater(List.of(c)))
                .startsWith("@incollection{").contains("publisher = {Springer}");

        Publication r = article();
        r.setTypePublication(TypePublication.RAPPORT_TECHNIQUE);
        assertThat(BibtexFormatter.formater(List.of(r)))
                .startsWith("@techreport{").contains("institution = {LIMTIC");
    }

    @Test
    void clesDeCitationUniques() {
        String bib = BibtexFormatter.formater(List.of(article(), article(), article()));
        assertThat(bib).contains("@article{BenAli2024deep,")
                .contains("@article{BenAli2024deepa,")
                .contains("@article{BenAli2024deepb,");
        assertThat(new HashSet<>(List.of(bib.split("@article\\{")))).hasSizeGreaterThan(3);
    }

    @Test
    void echappementDesCaracteresSpeciaux() {
        assertThat(BibtexFormatter.echapper("50% {x}_y #1 a\nb")).isEqualTo("50\\% \\{x\\}\\_y \\#1 a b");
    }

    @Test
    void publicationSansAuteurNiVenueNePlantePas() {
        Publication p = Publication.builder().titre("Titre").anneePublication(2020).build();
        String bib = BibtexFormatter.formater(List.of(p));
        assertThat(bib).startsWith("@article{2020titre,").doesNotContain("author");
    }
}
