import http, { Server } from 'http';
import { app } from './app';
import { prisma } from './config/prisma';
import envVariables from './config/env';
import { logger } from './config/logger';

let server: Server | null = null;
async function checkDatabaseConnection() {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Database connection established.');
  } catch (error) {
    logger.fatal({ err: error }, 'Database connection failed.');
    process.exit(1);
  }
}

async function startServer() {
  try {
    server = http.createServer(app);
    await checkDatabaseConnection();

    server.listen(envVariables.PORT, () => {
      logger.info(`Server is running on port ${envVariables.PORT}`);
    });

    handleProcessEvents();
  } catch (error) {
    logger.fatal({ err: error }, 'Error during server startup.');
    process.exit(1);
  }
}

/**
 * Gracefully shutdown the server and close database connections.
 * @param {string} signal - The termination signal received.
 */
async function gracefulShutdown(signal: string) {
  logger.warn({ signal }, `Received ${signal}, shutting down gracefully...`);

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');

      try {
        await prisma.$disconnect();
        logger.info('Server shutdown complete.');
      } catch (error) {
        logger.error({ err: error }, 'Error during shutdown.');
      }

      process.exit(0);
    });
  } else {
    try {
      await prisma.$disconnect();
    } catch {
      // ignore
    }
    process.exit(0);
  }
}

/**
 * Handle system signals and unexpected errors.
 */
function handleProcessEvents() {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught Exception');
    gracefulShutdown('uncaughtException');
  });

  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Unhandled Rejection');
    gracefulShutdown('unhandledRejection');
  });
}

// Start the application
startServer();
