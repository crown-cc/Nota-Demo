FROM mwader/static-ffmpeg:7.1.1 AS audio
FROM public.ecr.aws/docker/library/node:22.14.0-bookworm-slim
WORKDIR /app
COPY --from=audio /ffmpeg /ffprobe /usr/local/bin/
COPY release/api/ ./
ENV NODE_ENV=production
RUN mkdir /audio && chown node /audio
USER node
CMD ["node","dist/main.js"]
