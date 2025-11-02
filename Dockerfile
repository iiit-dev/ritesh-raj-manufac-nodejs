FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
 

# Install dependencies
RUN npm ci

# Copy Prisma schema
COPY prisma ./prisma

# Generate Prisma client
RUN npx prisma generate

# Copy source code
COPY src ./src

 

# Expose port
EXPOSE 3000

# Start command (overridden in docker-compose)
CMD ["npm", "start"]

