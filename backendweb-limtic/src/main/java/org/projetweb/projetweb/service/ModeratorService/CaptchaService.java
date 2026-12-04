package org.projetweb.projetweb.service.ModeratorService;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Captcha ALTCHA (preuve de travail, 100 % local, aucun service tiers ni cookie), conforme au format
 * du widget {@code altcha} du front :
 * <ul>
 *   <li>défi : {@code challenge = SHA-256(salt + nombre)}, {@code signature = HMAC-SHA-256(clé, challenge)},
 *       le sel porte l'expiration ({@code ?expires=<epoch>}, 5 minutes) ;</li>
 *   <li>solution : JSON en Base64 {@code {algorithm, challenge, number, salt, signature}} ;</li>
 *   <li>une solution ne sert qu'une fois (signatures déjà utilisées mémorisées jusqu'à leur expiration).</li>
 * </ul>
 * Clé HMAC : {@code ALTCHA_HMAC_KEY}. Aucun service de captcha tiers (BUG-14).
 */
@Service
public class CaptchaService {

    static final String ALGORITHME = "SHA-256";

    private final byte[] cle;
    private final long nombreMax;
    private final long dureeSecondes;
    private final ObjectMapper mapper;
    private final Clock horloge;
    private final SecureRandom alea = new SecureRandom();
    /** Signature d'une solution acceptée → expiration (epoch, secondes). */
    private final Map<String, Long> utilisees = new ConcurrentHashMap<>();

    @Autowired
    public CaptchaService(@Value("${captcha.altcha.hmac-key}") String cle,
                          @Value("${captcha.altcha.nombre-max:100000}") long nombreMax,
                          @Value("${captcha.altcha.duree-secondes:300}") long dureeSecondes,
                          ObjectMapper mapper) {
        this(cle, nombreMax, dureeSecondes, mapper, Clock.systemUTC());
    }

    CaptchaService(String cle, long nombreMax, long dureeSecondes, ObjectMapper mapper, Clock horloge) {
        this.cle = cle.getBytes(StandardCharsets.UTF_8);
        this.nombreMax = nombreMax;
        this.dureeSecondes = dureeSecondes;
        this.mapper = mapper;
        this.horloge = horloge;
    }

    /** Nouveau défi signé (GET /api/captcha/challenge). */
    public Map<String, Object> creerDefi() {
        byte[] b = new byte[12];
        alea.nextBytes(b);
        long expire = maintenant() + dureeSecondes;
        String sel = HexFormat.of().formatHex(b) + "?expires=" + expire;
        long nombre = (long) (alea.nextDouble() * (nombreMax + 1));
        String challenge = sha256(sel + nombre);
        Map<String, Object> defi = new LinkedHashMap<>();
        defi.put("algorithm", ALGORITHME);
        defi.put("challenge", challenge);
        defi.put("maxnumber", nombreMax);
        defi.put("salt", sel);
        defi.put("signature", hmac(challenge));
        return defi;
    }

    /** Vérifie une solution du widget ; faux si elle est invalide, expirée ou déjà utilisée. */
    public boolean verifierToken(String jeton) {
        if (jeton == null || jeton.isBlank() || jeton.length() > 2000) return false;
        try {
            JsonNode p = mapper.readTree(Base64.getDecoder().decode(jeton.trim()));
            String algorithme = p.path("algorithm").asText("");
            String challenge = p.path("challenge").asText("");
            String sel = p.path("salt").asText("");
            String signature = p.path("signature").asText("");
            JsonNode nombre = p.path("number");
            if (!ALGORITHME.equals(algorithme) || challenge.isEmpty() || sel.isEmpty() || signature.isEmpty()
                    || !nombre.canConvertToLong()) return false;
            long expire = expiration(sel);
            long now = maintenant();
            if (expire <= now) return false;
            if (!egaux(sha256(sel + nombre.asLong()), challenge) || !egaux(hmac(challenge), signature)) return false;
            purger(now);
            return utilisees.putIfAbsent(signature, expire) == null;
        } catch (Exception e) {
            return false;
        }
    }

    private void purger(long now) {
        utilisees.entrySet().removeIf(e -> e.getValue() <= now);
    }

    /** Expiration lue dans le sel ({@code …?expires=<epoch>}) ; un défi sans expiration est refusé. */
    static long expiration(String sel) {
        int i = sel.indexOf('?');
        if (i < 0) return 0;
        for (String param : sel.substring(i + 1).split("&")) {
            if (param.startsWith("expires=")) {
                try {
                    return Long.parseLong(param.substring("expires=".length()));
                } catch (NumberFormatException e) {
                    return 0;
                }
            }
        }
        return 0;
    }

    private long maintenant() {
        return horloge.instant().getEpochSecond();
    }

    private static boolean egaux(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.toLowerCase().getBytes(StandardCharsets.UTF_8));
    }

    static String sha256(String texte) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(texte.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private String hmac(String texte) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(cle, "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(texte.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
