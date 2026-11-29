import { env } from './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { corsOptions } from './config/cors.js';
import { trustedOrigin } from './middleware/trustedOrigin.js';
import routes from './routes/index.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();
// Render terminates HTTPS before forwarding to Node. Trust only the configured hops.
app.set('trust proxy', env.trustProxyHops);

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: '1mb' }));

app.use('/api', trustedOrigin, routes);

app.use(notFound);
app.use(errorHandler);

export default app;
