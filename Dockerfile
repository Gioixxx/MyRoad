# Il gioco servito da nginx senza privilegi sulla porta 3000. Solo file statici: niente Node.
# Prima serve l'export in `out/`: lo prepara scripts/build-pi.ps1, che costruisce anche l'immagine.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine-slim@sha256:5d8bb9437d74a600ec5dbf90c035451c724dc33eac8d3a71078f6f8612c345f6

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY out /srv/myroad

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 --start-period=5s \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/"]
