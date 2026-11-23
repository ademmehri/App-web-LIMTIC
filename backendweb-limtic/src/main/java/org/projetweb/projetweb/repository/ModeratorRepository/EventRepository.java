
package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.Event;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EventRepository extends JpaRepository<Event, Long> {

    // Récupérer les événements selon leur statut
    List<Event> findByStatus(Event.EventStatus status);

    // Récupérer les événements selon leur type
    List<Event> findByType(Event.EventType type);

    // Rechercher les événements par titre
    List<Event> findByTitleContainingIgnoreCase(String title);
}
