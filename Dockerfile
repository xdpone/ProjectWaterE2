FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
RUN mkdir -p /app/data /app/uploads
ENV PORT=3000
ENV EXTRA_PORTS=
EXPOSE 3000
CMD ["node", "server.js"]
