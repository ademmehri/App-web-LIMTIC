
package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.GalleryPhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface GalleryRepository extends JpaRepository<GalleryPhoto, Long> {

    List<GalleryPhoto> findAllByOrderByDisplayOrderAscCreatedAtDesc();

    /** Photos d'un événement, dans l'ordre d'affichage (BUG-22). */
    List<GalleryPhoto> findByEventIdOrderByDisplayOrderAscCreatedAtAsc(Long eventId);

    /** Événement supprimé : ses photos restent dans la galerie générale. */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("update GalleryPhoto g set g.eventId = null where g.eventId = :eventId")
    int detacherDeLEvenement(@org.springframework.data.repository.query.Param("eventId") Long eventId);

}
