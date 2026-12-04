package org.projetweb.projetweb.service.audit;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** « Firefox 132 » / « Windows » à partir de l'en-tête User-Agent (l'en-tête complet n'est pas conservé). */
public final class AgentUtilisateur {

    private AgentUtilisateur() {}

    public record Resultat(String navigateur, String systeme) {}

    /** Ordre important : Edge et Opera contiennent aussi « Chrome/ », Chrome contient « Safari/ ». */
    private static final Pattern[] NAVIGATEURS = {
            Pattern.compile("Edg(?:e|A|iOS)?/(\\d+)"),
            Pattern.compile("OPR/(\\d+)"),
            Pattern.compile("Firefox/(\\d+)"),
            Pattern.compile("FxiOS/(\\d+)"),
            Pattern.compile("Chrome/(\\d+)"),
            Pattern.compile("CriOS/(\\d+)"),
            Pattern.compile("Version/(\\d+)[.\\d]* .*Safari/"),
    };
    private static final String[] NOMS = {"Edge", "Opera", "Firefox", "Firefox", "Chrome", "Chrome", "Safari"};
    private static final Pattern ANDROID = Pattern.compile("Android (\\d+)");
    private static final Pattern IOS = Pattern.compile("iPhone OS (\\d+)");

    public static Resultat analyser(String ua) {
        if (ua == null || ua.isBlank()) return new Resultat(null, null);
        String navigateur = null;
        for (int i = 0; i < NAVIGATEURS.length; i++) {
            Matcher m = NAVIGATEURS[i].matcher(ua);
            if (m.find()) {
                navigateur = NOMS[i] + " " + m.group(1);
                break;
            }
        }
        if (navigateur == null) {
            String premier = ua.trim().split("[\\s/]")[0]; // curl, PostmanRuntime…
            navigateur = premier.length() > 40 ? premier.substring(0, 40) : premier;
        }
        return new Resultat(navigateur, systeme(ua));
    }

    private static String systeme(String ua) {
        Matcher m;
        if (ua.contains("Windows")) return "Windows"; // Windows 10 et 11 envoient la même valeur
        if ((m = ANDROID.matcher(ua)).find()) return "Android " + m.group(1);
        if (ua.contains("iPad")) return "iPadOS";
        if ((m = IOS.matcher(ua)).find()) return "iOS " + m.group(1);
        if (ua.contains("Mac OS X")) return "macOS";
        if (ua.contains("CrOS")) return "ChromeOS";
        if (ua.contains("Ubuntu")) return "Ubuntu";
        if (ua.contains("Linux")) return "Linux";
        return null;
    }
}
