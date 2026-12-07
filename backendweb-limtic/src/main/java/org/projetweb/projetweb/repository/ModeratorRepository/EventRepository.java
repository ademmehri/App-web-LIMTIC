
package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

public interface EventRepository extends JpaRepository<Event, Long> {

    // Récupérer les événements selon leur statut
    List<Event> findByStatus(Event.EventStatus status);

    // Récupérer les événements selon leur type
    List<Event> findByType(Event.EventType type);

    // Rechercher les événements par titre
    List<Event> findByTitleContainingIgnoreCase(String title);

    /** Retire la couverture des événements qui utilisaient cette photo (supprimée de la galerie). */
    @Transactional
    @Modifying
    @Query("update Event e set e.imageUrl = null, e.imageAlt = null where e.imageUrl = :url")
    int retirerCouverture(@Param("url") String url);
}
