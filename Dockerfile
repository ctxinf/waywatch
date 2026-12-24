FROM node:24-bookworm-slim AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl xz-utils \
 && rm -rf /var/lib/apt/lists/* \
 && curl -fsSLO https://ziglang.org/download/0.16.0/zig-x86_64-linux-0.16.0.tar.xz \
 && echo "70e49664a74374b48b51e6f3fdfbf437f6395d42509050588bd49abe52ba3d00  zig-x86_64-linux-0.16.0.tar.xz" | sha256sum -c - \
 && tar xf zig-x86_64-linux-0.16.0.tar.xz \
 && mv zig-x86_64-linux-0.16.0 /opt/zig \
 && rm zig-x86_64-linux-0.16.0.tar.xz
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app.jsx index.html main.zig build.sh ./
RUN PATH="/opt/zig:$PATH" ./build.sh

FROM gcr.io/distroless/cc-debian12
COPY --from=build /src/waywatch /waywatch
EXPOSE 28130
ENTRYPOINT ["/waywatch", "--host", "0.0.0.0"]
