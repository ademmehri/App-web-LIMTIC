
package org.projetweb.projetweb.service.ModeratorService;

import com.fasterxml.jackson.annotation.JsonProperty;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Service
public class CaptchaService {

    @Value("${captcha.turnstile.secret-key}")
    private String secretKey;

    @Value("${captcha.turnstile.verify-url}")
    private String verifyUrl;

    private final RestClient restClient;

    public CaptchaService(RestClient.Builder builder) {
        this.restClient = builder.build();
    }

    public boolean verifierToken(String token) {

        if (token == null || token.isBlank()) {
            return false;
        }

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("secret", secretKey);
        body.add("response", token);

        try {
            TurnstileResponse response = restClient.post()
                    .uri(verifyUrl)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(body)
                    .retrieve()
                    .body(TurnstileResponse.class);

            return response != null && response.success;

        } catch (RestClientException exception) {
            return false;
        }
    }

    public static class TurnstileResponse {

        private boolean success;

        @JsonProperty("success")
        public boolean isSuccess() {
            return success;
        }

        @JsonProperty("success")
        public void setSuccess(boolean success) {
            this.success = success;
        }
    }
}
