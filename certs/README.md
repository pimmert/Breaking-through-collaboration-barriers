# certs/

Plaats hier je ING mTLS- en signing-certificaten (PEM). Deze map staat in
`.gitignore` — er wordt niets van de inhoud gecommit, alleen dit bestand.

Benodigde bestanden (paden zijn configureerbaar via `.env`, zie
`.env.example`):

- `tls-cert.pem`, `tls-key.pem` — mTLS client-certificaat (QWAC) + private key.
- `signing-key.pem` — private key voor het signeren van requests (QSEAL).

Voor de ING-sandbox krijg je testcertificaten via het Developer Portal nadat
je je app hebt geregistreerd op
https://developer.ing.com/api-marketplace/marketplace.
