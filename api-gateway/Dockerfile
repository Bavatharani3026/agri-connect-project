FROM node:22-alpine
WORKDIR /home/node/app
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node server.js ./
ENV NODE_ENV=production
ENV PORT=8085
USER node
EXPOSE 8085
CMD ["node", "server.js"]
