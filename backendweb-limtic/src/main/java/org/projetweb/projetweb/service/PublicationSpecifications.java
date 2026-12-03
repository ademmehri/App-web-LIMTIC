package org.projetweb.projetweb.service;

import jakarta.persistence.criteria.*;
import org.projetweb.projetweb.dto.PublicationDtos.PublicationFiltre;
import org.projetweb.projetweb.model.*;
import org.projetweb.projetweb.model.enums.Indexation;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * Construit la requête dynamique de recherche des publications (H-06).
 * Les recherches sur collections (mots-clés, auteurs, axes) utilisent des sous-requêtes EXISTS :
 * pas de DISTINCT, donc la pagination et le tri restent corrects.
 */
public final class PublicationSpecifications {

    private PublicationSpecifications() {
    }

    public static Specification<Publication> depuisFiltre(PublicationFiltre f,
                                                          Collection<Indexation> indexationsImpactees) {
        return (root, query, cb) -> {
            List<Predicate> p = new ArrayList<>();

            if (f.isPublieesSeulement()) {
                p.add(cb.equal(root.get("statut"), Publication.StatutPublication.PUBLIEE));
            }
            if (f.getStatut() != null) {
                p.add(cb.equal(root.get("statut"), f.getStatut()));
            }
            if (f.getStatutValidation() != null) {
                p.add(cb.equal(root.get("statutValidation"), f.getStatutValidation()));
            }
            if (f.getType() != null) {
                p.add(cb.equal(root.get("typePublication"), f.getType()));
            }
            if (f.getAnnee() != null) {
                p.add(cb.equal(root.get("anneePublication"), f.getAnnee()));
            }
            if (f.getAnneeMin() != null) {
                p.add(cb.greaterThanOrEqualTo(root.<Integer>get("anneePublication"), f.getAnneeMin()));
            }
            if (f.getAnneeMax() != null) {
                p.add(cb.lessThanOrEqualTo(root.<Integer>get("anneePublication"), f.getAnneeMax()));
            }
            if (f.getQuartile() != null) {
                p.add(cb.equal(root.get("quartile"), f.getQuartile()));
            }
            if (f.getCoreRank() != null) {
                p.add(cb.equal(root.get("coreRank"), f.getCoreRank()));
            }
            if (f.getIndexation() != null) {
                p.add(cb.equal(root.get("indexation"), f.getIndexation()));
            }
            if (f.getJournalId() != null) {
                p.add(cb.equal(root.get("journal").get("id"), f.getJournalId()));
            }
            if (f.getConferenceId() != null) {
                p.add(cb.equal(root.get("conference").get("id"), f.getConferenceId()));
            }
            if (f.getEstImpactee() != null) {
                boolean aucune = indexationsImpactees == null || indexationsImpactees.isEmpty();
                if (f.getEstImpactee()) {
                    p.add(aucune ? cb.disjunction() : root.get("indexation").in(indexationsImpactees));
                } else if (!aucune) {
                    p.add(cb.or(cb.isNull(root.get("indexation")),
                            cb.not(root.get("indexation").in(indexationsImpactees))));
                }
            }
            if (f.getAuteurId() != null) {
                p.add(aPourAuteur(root, query, cb, "chercheur", f.getAuteurId()));
            }
            if (f.getDoctorantId() != null) {
                p.add(aPourAuteur(root, query, cb, "doctorant", f.getDoctorantId()));
            }
            if (f.getAxeId() != null) {
                Subquery<Long> sq = query.subquery(Long.class);
                Root<Publication> p2 = sq.from(Publication.class);
                Join<Publication, Domaine> axe = p2.join("axes");
                sq.select(p2.<Long>get("id")).where(
                        cb.equal(p2.get("id"), root.get("id")),
                        cb.equal(axe.get("id"), f.getAxeId()));
                p.add(cb.exists(sq));
            }
            if (f.getDeCompteId() != null || f.getDeChercheurId() != null) {
                List<Predicate> ou = new ArrayList<>();
                if (f.getDeCompteId() != null) {
                    ou.add(cb.equal(root.get("compte").get("id"), f.getDeCompteId()));
                }
                if (f.getDeChercheurId() != null) {
                    ou.add(aPourAuteur(root, query, cb, "chercheur", f.getDeChercheurId()));
                }
                p.add(cb.or(ou.toArray(new Predicate[0])));
            }
            if (StringUtils.hasText(f.getQ())) {
                p.add(texteLibre(root, query, cb, f.getQ().trim()));
            }
            return cb.and(p.toArray(new Predicate[0]));
        };
    }

    // ─── Sous-requêtes ───────────────────────────────────────────────────────

    private static Predicate aPourAuteur(Root<Publication> root, CriteriaQuery<?> query,
                                         CriteriaBuilder cb, String lien, Long id) {
        Subquery<Long> sq = query.subquery(Long.class);
        Root<AuteurPublication> a = sq.from(AuteurPublication.class);
        sq.select(a.<Long>get("id")).where(
                cb.equal(a.get("publication"), root),
                cb.equal(a.get(lien).get("id"), id));
        return cb.exists(sq);
    }

    private static Predicate texteLibre(Root<Publication> root, CriteriaQuery<?> query,
                                        CriteriaBuilder cb, String texte) {
        String motif = "%" + echapper(texte.toLowerCase()) + "%";
        List<Predicate> ou = new ArrayList<>();

        ou.add(like(cb, root.<String>get("titre"), motif));
        ou.add(like(cb, root.<String>get("resume"), motif));
        ou.add(like(cb, root.<String>get("doi"), motif));

        // Mots-clés
        Subquery<Long> mots = query.subquery(Long.class);
        Root<Publication> pm = mots.from(Publication.class);
        Join<Publication, String> mc = pm.join("motsCles");
        mots.select(pm.<Long>get("id")).where(
                cb.equal(pm.get("id"), root.get("id")),
                like(cb, mc, motif));
        ou.add(cb.exists(mots));

        // Auteurs (internes : chercheur / doctorant / cadre ; externes : texte)
        Subquery<Long> auteurs = query.subquery(Long.class);
        Root<AuteurPublication> a = auteurs.from(AuteurPublication.class);
        Join<AuteurPublication, Chercheur> ch = a.join("chercheur", JoinType.LEFT);
        Join<Chercheur, Compte> co = ch.join("compte", JoinType.LEFT);
        Join<AuteurPublication, Doctorant> d = a.join("doctorant", JoinType.LEFT);
        Join<AuteurPublication, CadreEquivalent> ca = a.join("cadre", JoinType.LEFT);
        auteurs.select(a.<Long>get("id")).where(
                cb.equal(a.get("publication"), root),
                cb.or(
                        nomLike(cb, a.<String>get("nomExterne"), a.<String>get("prenomExterne"), motif),
                        nomLike(cb, co.<String>get("nom"), co.<String>get("prenom"), motif),
                        nomLike(cb, d.<String>get("nom"), d.<String>get("prenom"), motif),
                        nomLike(cb, ca.<String>get("nom"), ca.<String>get("prenom"), motif)));
        ou.add(cb.exists(auteurs));

        return cb.or(ou.toArray(new Predicate[0]));
    }

    /** Nom, prénom, « nom prénom » ou « prénom nom » contient le motif. */
    private static Predicate nomLike(CriteriaBuilder cb, Expression<String> nom,
                                     Expression<String> prenom, String motif) {
        Expression<String> nomPrenom = cb.concat(cb.concat(cb.lower(nom), " "), cb.lower(prenom));
        Expression<String> prenomNom = cb.concat(cb.concat(cb.lower(prenom), " "), cb.lower(nom));
        return cb.or(
                like(cb, nom, motif),
                like(cb, prenom, motif),
                cb.like(nomPrenom, motif, '\\'),
                cb.like(prenomNom, motif, '\\'));
    }

    private static Predicate like(CriteriaBuilder cb, Expression<String> expr, String motif) {
        return cb.like(cb.lower(expr), motif, '\\');
    }

    private static String echapper(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
