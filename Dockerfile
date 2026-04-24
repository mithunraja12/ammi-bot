# Using a newer, stable Puppeteer image
FROM ghcr.io/puppeteer/puppeteer:21.11.0

USER root

# We skip 'apt-get update' because it keeps failing on Render.
# This goes straight to installing the bot.
WORKDIR /usr/src/app

COPY package*.json ./

# Install only the essentials for the bot
RUN npm install --production --no-bin-links

COPY . .

# Render's required port
ENV PORT=10000
EXPOSE 10000

# We start the bot directly
CMD [ "node", "bot.js" ]
