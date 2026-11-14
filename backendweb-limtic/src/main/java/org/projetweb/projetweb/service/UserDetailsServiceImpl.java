package org.projetweb.projetweb.service;



import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.projetweb.projetweb.repository.CompteRepository;

@Service                          // ← @Service, pas dans SecurityConfig
@RequiredArgsConstructor
public class UserDetailsServiceImpl implements UserDetailsService {

    private final CompteRepository compteRepository;

    @Override
    public UserDetails loadUserByUsername(String email)
            throws UsernameNotFoundException {
        return compteRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException(
                        "Compte introuvable : " + email));
    }
}
