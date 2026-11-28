import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import conversationRoutes from './conversations.routes.js';
import notificationRoutes from './notifications.routes.js';
import searchRoutes from './search.routes.js';
import workflowRoutes from './workflows.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import agentRoutes from './agents.routes.js';

const router = Router();
router.use('/auth', authRoutes);
router.use('/conversations', conversationRoutes);
router.use('/notifications', notificationRoutes);
router.use('/search', searchRoutes);
router.use('/workflows', workflowRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/agents', agentRoutes);

router.use('/health', healthRoutes);

export default router;
