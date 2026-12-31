# The ETI lan-server, built from its release zips: the binaries are not in git, so build.sh next to this file builds
# and pushes the image by hand, from the zips unpacked into vendor/linux-amd64 and vendor/linux-arm64.
# The amd64 binaries are linked against glibc 2.34+ (the arm64 ones are static), so the base is a glibc image.
FROM debian:bookworm-slim

LABEL org.opencontainers.image.source=https://github.com/MrWook/LanLoft/tree/main/apps/lan-server
LABEL org.opencontainers.image.description="The ETI lan-server for a LanLoft setup"

# ca-certificates for the server's own https calls (update check, rclone sync peers)
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*

ARG TARGETARCH
WORKDIR /app
COPY --chmod=755 vendor/linux-${TARGETARCH}/ ./

# data_dir in config.yaml is ./data, i.e. /app/data. The server runs as uid 1000, the node user of the backend image,
# which opens players.db in this volume and has to write its -shm file; a new volume takes over the folder's owner.
# The shipped config.yaml becomes the default that the entrypoint copies into the volume on the first start, so the
# organizer's changes to it survive a new container.
COPY --chmod=755 entrypoint.sh /usr/local/bin/entrypoint.sh
RUN mkdir -p /app/data && mv /app/config.yaml /app/config.default.yaml && chown -R 1000:1000 /app
USER 1000:1000
VOLUME ["/app/data"]

# http_port and irc_port of config.yaml; Docker lets an unprivileged user bind port 80 inside the container
EXPOSE 80 13339

# The server needs a terminal (it stops its http server without one), so script gives it a pseudo terminal
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["script", "--quiet", "--flush", "--return", "--command", "./lan-server", "/dev/null"]
