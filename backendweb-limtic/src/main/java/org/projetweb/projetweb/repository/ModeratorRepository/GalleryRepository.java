
package org.projetweb.projetweb.repository.ModeratorRepository;

import org.projetweb.projetweb.model.ModeratorModel.GalleryPhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface GalleryRepository extends JpaRepository<GalleryPhoto, Long> {

    List<GalleryPhoto> findAllByOrderByDisplayOrderAscCreatedAtDesc();

}
