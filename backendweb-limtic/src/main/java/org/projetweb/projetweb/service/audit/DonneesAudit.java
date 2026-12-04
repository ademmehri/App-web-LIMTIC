package org.projetweb.projetweb.service.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Nettoyage des états « avant » / « après » : clés sensibles retirées (mot de passe, jeton, secret, hash),
 * CIN masqué « •••• 1234 », textes longs tronqués. Appliqué à tout ce qui entre dans le journal.
 */
public final class DonneesAudit {

    private DonneesAudit() {}

    static final int TEXTE_MAX = 4000;

    /** motDePasse, password, mdp, token, refreshToken, secret, hash, signature HMAC… */
    private static final Pattern CLE_INTERDITE = Pattern.compile(
            "(?i)(.*(motdepasse|mot_de_passe|password|passwd|token|secret|hash|credential).*|mdp|sig)");
    /** cin, cinChiffre, numeroCin, cin_hash… (pas « vaccin »). */
    private static final Pattern CLE_CIN = Pattern.compile("(cin|CIN|cin[A-Z_].*|.*Cin|.*_cin|.*CIN)");

    public static boolean cleInterdite(String cle) {
        return cle != null && CLE_INTERDITE.matcher(cle.replace("-", "")).matches();
    }

    public static boolean cleCin(String cle) {
        return cle != null && CLE_CIN.matcher(cle).matches();
    }

    /** « •••• 1234 » (les 4 derniers chiffres), « •••• » s'il y a moins de 4 chiffres. */
    public static String masquerCin(String cin) {
        if (cin == null || cin.isBlank()) return cin;
        if (cin.startsWith("••••")) return cin;
        String chiffres = cin.replaceAll("\\D", "");
        return chiffres.length() < 4 ? "••••" : "•••• " + chiffres.substring(chiffres.length() - 4);
    }

    /** Objet quelconque → JSON nettoyé, ou {@code null}. */
    public static String json(Object etat, ObjectMapper mapper) {
        if (etat == null) return null;
        JsonNode n = etat instanceof JsonNode j ? j.deepCopy() : mapper.valueToTree(etat);
        if (n == null || n.isNull()) return null;
        return nettoyer(n).toString();
    }

    static JsonNode nettoyer(JsonNode n) {
        if (n == null) return null;
        if (n instanceof ObjectNode o) {
            List<String> retirer = new ArrayList<>();
            for (Iterator<Map.Entry<String, JsonNode>> it = o.fields(); it.hasNext(); ) {
                Map.Entry<String, JsonNode> e = it.next();
                String cle = e.getKey();
                if (cleInterdite(cle)) {
                    retirer.add(cle);
                } else if (cleCin(cle)) {
                    JsonNode v = e.getValue();
                    if (v != null && !v.isNull()) e.setValue(new TextNode(masquerCin(v.asText())));
                } else {
                    e.setValue(nettoyer(e.getValue()));
                }
            }
            o.remove(retirer);
            return o;
        }
        if (n instanceof ArrayNode a) {
            for (int i = 0; i < a.size(); i++) a.set(i, nettoyer(a.get(i)));
            return a;
        }
        if (n.isTextual() && n.asText().length() > TEXTE_MAX) {
            return new TextNode(n.asText().substring(0, TEXTE_MAX) + "…");
        }
        return n;
    }

    /** État « clé, valeur, clé, valeur… » (valeurs {@code null} acceptées, ordre conservé). */
    public static Map<String, Object> etat(Object... cleValeur) {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        for (int i = 0; i + 1 < cleValeur.length; i += 2) m.put(String.valueOf(cleValeur[i]), cleValeur[i + 1]);
        return m;
    }

    /** Texte libre (libellé, motif) : une ligne, longueur bornée, {@code null} si vide. */
    public static String ligne(String s, int max) {
        if (s == null) return null;
        String t = s.replaceAll("[\\r\\n\\t]+", " ").trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max - 1) + "…" : t;
    }

    static String sansAccents(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }
}
