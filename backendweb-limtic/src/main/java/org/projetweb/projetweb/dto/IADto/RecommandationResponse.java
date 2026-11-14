package org.projetweb.projetweb.dto.IADto;

import java.util.List;

public record RecommandationResponse(
        List<PublicationRecommandee> recommandations
) {
    public record PublicationRecommandee(
            Long         id,
            String       titre,
            int          annee,
            List<String> motsCles,
            double       score,    // 0 – 100
            String       raison,    // explication IA
                String       resume
    ) {}
}
