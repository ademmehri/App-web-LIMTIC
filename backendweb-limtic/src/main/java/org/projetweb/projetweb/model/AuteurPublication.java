package org.projetweb.projetweb.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * H-03 : auteur d'une publication, ordonné.
 * Un auteur est soit interne (lié à une fiche chercheur, doctorant ou cadre),
 * soit externe (nom en texte). Exactement une des quatre options est renseignée
 * (contrôlé par le service). Pour un auteur interne, nomExterne / prenomExterne gardent une copie du nom
 * au moment de la saisie : si la fiche du membre est supprimée, le lien passe à NULL (ON DELETE SET NULL)
 * et l'auteur reste affiché comme auteur externe, au lieu de bloquer la suppression du membre ou
 * d'effacer l'historique des publications. Pas de contrainte d'unicité (publication, ordre) en base :
 * le remplacement de la liste ferait échouer l'ordre INSERT/DELETE de Hibernate.
 */
@Entity
@Table(name = "publication_auteurs")
@Getter @Setter @NoArgsConstructor
public class AuteurPublication {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "publication_id", nullable = false)
    private Publication publication;

    @Column(nullable = false)
    private int ordre;

    @ManyToOne(fetch = FetchType.LAZY)
    @OnDelete(action = OnDeleteAction.SET_NULL)
    @JoinColumn(name = "chercheur_id")
    private Chercheur chercheur;

    @ManyToOne(fetch = FetchType.LAZY)
    @OnDelete(action = OnDeleteAction.SET_NULL)
    @JoinColumn(name = "doctorant_id")
    private Doctorant doctorant;

    @ManyToOne(fetch = FetchType.LAZY)
    @OnDelete(action = OnDeleteAction.SET_NULL)
    @JoinColumn(name = "cadre_id")
    private CadreEquivalent cadre;

    @Size(max = 100)
    private String nomExterne;

    @Size(max = 100)
    private String prenomExterne;

    public boolean estInterne() {
        return chercheur != null || doctorant != null || cadre != null;
    }
}
