package org.projetweb.projetweb.service;



import lombok.RequiredArgsConstructor;
import org.projetweb.projetweb.exception.TokenRefreshException;
import org.projetweb.projetweb.model.Compte;
import org.projetweb.projetweb.model.RefreshToken;
import org.projetweb.projetweb.repository.RefreshTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;


import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    @Value("${application.jwt.refresh-expiration}")
    private Long refreshExpiration;

    private final RefreshTokenRepository refreshTokenRepository;

    @Transactional
    public RefreshToken creerRefreshToken(Compte compte) {
        refreshTokenRepository.deleteByCompte(compte);

        RefreshToken refreshToken = RefreshToken.builder()
                .compte(compte)
                .token(UUID.randomUUID().toString())
                .expiryDate(Instant.now().plusMillis(refreshExpiration))
                .build();

        return refreshTokenRepository.save(refreshToken);
    }

    public RefreshToken verifierExpiration(RefreshToken token) {
        if (token.isExpired()) {
            refreshTokenRepository.delete(token);
            throw new TokenRefreshException(token.getToken(),
                    "Le refresh token a expiré. Veuillez vous reconnecter.");
        }
        return token;
    }

    public RefreshToken trouverParToken(String token) {
        return refreshTokenRepository.findByToken(token)
                .orElseThrow(() -> new TokenRefreshException(token, "Refresh token introuvable."));
    }

    @Transactional
    public void supprimerParCompte(Compte compte) {
        refreshTokenRepository.deleteByCompte(compte);
    }
}
