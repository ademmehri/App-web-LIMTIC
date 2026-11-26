package org.projetweb.projetweb.security.crypto;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

@Component
public class CinCrypto {

    private static final int IV_LEN = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static volatile SecretKeySpec aesKey;
    private static volatile SecretKeySpec hmacKey;

    public CinCrypto(@Value("${application.cin.key}") String secret) {
        byte[] k = secret.getBytes(StandardCharsets.UTF_8);
        if (k.length != 32) {
            throw new IllegalStateException(
                    "application.cin.key doit contenir exactement 32 caracteres ASCII.");
        }
        aesKey = new SecretKeySpec(k, "AES");
        hmacKey = new SecretKeySpec(k, "HmacSHA256");
    }

    private static void verifierInit() {
        if (aesKey == null || hmacKey == null) {
            throw new IllegalStateException("CinCrypto non initialise (cle application.cin.key).");
        }
    }

    public static String encrypt(String clair) {
        verifierInit();
        try {
            byte[] iv = new byte[IV_LEN];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(TAG_BITS, iv));
            byte[] ct = cipher.doFinal(clair.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(ct, 0, out, iv.length, ct.length);
            return Base64.getEncoder().encodeToString(out);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Chiffrement du CIN impossible", e);
        }
    }

    public static String decrypt(String stocke) {
        verifierInit();
        try {
            byte[] in = Base64.getDecoder().decode(stocke);
            byte[] iv = new byte[IV_LEN];
            System.arraycopy(in, 0, iv, 0, IV_LEN);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, aesKey, new GCMParameterSpec(TAG_BITS, iv));
            byte[] clair = cipher.doFinal(in, IV_LEN, in.length - IV_LEN);
            return new String(clair, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Dechiffrement du CIN impossible", e);
        }
    }

    /** Empreinte deterministe, servant uniquement a verifier l'unicite. */
    public static String hash(String clair) {
        verifierInit();
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(hmacKey);
            return HexFormat.of().formatHex(mac.doFinal(clair.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Hachage du CIN impossible", e);
        }
    }
}