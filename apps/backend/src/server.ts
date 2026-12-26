import path from 'node:path';
import dotenv from 'dotenv';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { runWithContext, type RequestContext } from './context';
import { attach } from './http';
import * as authRoutes from './routes/auth';
import * as accountRoutes from './routes/account';
import * as publicRoutes from './routes/public';
import * as adminRoutes from './routes/admin';
import * as adminDataRoutes from './routes/admin-data';
import * as r_admin_jobs__id__details_route from './routes/admin/jobs/[id]/details/route';
import * as r_admin_jobs_activity_route from './routes/admin/jobs/activity/route';
import * as r_analysis_jobs__id__restore_route from './routes/analysis/jobs/[id]/restore/route';
import * as r_analysis_jobs__id__retry_route from './routes/analysis/jobs/[id]/retry/route';
import * as r_analysis_jobs__id__route from './routes/analysis/jobs/[id]/route';
import * as r_analysis_jobs__id__visibility_route from './routes/analysis/jobs/[id]/visibility/route';
import * as r_analysis_jobs_deleted_route from './routes/analysis/jobs/deleted/route';
import * as r_analysis_jobs_route from './routes/analysis/jobs/route';
import * as r_market_instruments__id__decisions_route from './routes/market/instruments/[id]/decisions/route';
import * as r_market_instruments__id__route from './routes/market/instruments/[id]/route';
import * as r_market_instruments__id__sync_route from './routes/market/instruments/[id]/sync/route';
import * as r_market_instruments_route from './routes/market/instruments/route';
import * as r_paper_analyze_route from './routes/paper/analyze/route';
import * as r_paper_decisions__id__execute_route from './routes/paper/decisions/[id]/execute/route';
import * as r_paper_portfolio_route from './routes/paper/portfolio/route';
import * as r_paper_portfolio_settings_route from './routes/paper/portfolio/settings/route';
import * as r_paper_route from './routes/paper/route';
import * as r_paper_trades_route from './routes/paper/trades/route';
import * as r_paper_watchlist_route from './routes/paper/watchlist/route';
import * as r_stripe_checkout_route from './routes/stripe/checkout/route';
import * as r_stripe_webhook_route from './routes/stripe/webhook/route';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

type Handler = (
  request: Request,
  ctx: { params: Promise<any> }
) => Promise<Response> | Response;

const routes: Array<[method: string, path: string, handler: Handler]> = [
  ['GET', '/api/health', async () => Response.json({ ok: true })],
  ['POST', '/api/auth/sign-in', authRoutes.signIn],
  ['POST', '/api/auth/sign-up', authRoutes.signUp],
  ['POST', '/api/auth/sign-out', authRoutes.signOut],
  ['GET', '/api/auth/session', authRoutes.session],
  ['POST', '/api/auth/signup-code', authRoutes.signupCode],
  ['GET', '/api/user', accountRoutes.currentUser],
  ['GET', '/api/account', accountRoutes.currentAccount],
  ['POST', '/api/account/update', accountRoutes.updateAccount],
  ['POST', '/api/account/password', accountRoutes.updatePassword],
  ['POST', '/api/account/delete', accountRoutes.deleteAccount],
  ['GET', '/api/public/jobs', publicRoutes.listPublicJobs],
  ['GET', '/api/public/jobs/:publicId', publicRoutes.getPublicJob],
  ['POST', '/api/admin/model-configs', adminRoutes.createModelConfig],
  ['PATCH', '/api/admin/model-configs', adminRoutes.updateModelConfig],
  ['DELETE', '/api/admin/model-configs', adminRoutes.deleteModelConfig],
  ['PATCH', '/api/admin/model-configs/availability', adminRoutes.restoreModelAvailability],
  ['PUT', '/api/admin/pricing', adminRoutes.updateAnalysisPricing],
  ['PUT', '/api/admin/system/concurrency', adminRoutes.updateAnalysisConcurrencySettings],
  ['PATCH', '/api/admin/users/status', adminRoutes.setUserStatus],
  ['PATCH', '/api/admin/users/role', adminRoutes.setUserRole],
  ['POST', '/api/admin/accounts/credits', adminRoutes.adjustUserCredits],
  ['POST', '/api/admin/jobs/retry', adminRoutes.retryAnalysisJob],
  ['POST', '/api/admin/jobs/cancel', adminRoutes.cancelAnalysisJob],
  ['GET', '/api/admin/overview', adminDataRoutes.overview],
  ['GET', '/api/admin/users', adminDataRoutes.usersList],
  ['GET', '/api/admin/accounts', adminDataRoutes.accountsList],
  ['GET', '/api/admin/jobs', adminDataRoutes.jobsList],
  ['GET', '/api/admin/models', adminDataRoutes.modelsList],
  ['GET', '/api/admin/system', adminDataRoutes.system],
  ['GET', '/api/admin/pricing', adminDataRoutes.pricingList],
  ['GET', '/api/account/activity', adminDataRoutes.myActivity],
  ['GET', '/api/admin/jobs/:id', adminDataRoutes.jobDetail],
  ['GET', '/api/admin/jobs/:id/details', r_admin_jobs__id__details_route.GET],
  ['GET', '/api/admin/jobs/activity', r_admin_jobs_activity_route.GET],
  ['POST', '/api/analysis/jobs/:id/restore', r_analysis_jobs__id__restore_route.POST],
  ['POST', '/api/analysis/jobs/:id/retry', r_analysis_jobs__id__retry_route.POST],
  ['GET', '/api/analysis/jobs/deleted', r_analysis_jobs_deleted_route.GET],
  ['GET', '/api/analysis/jobs/:id', r_analysis_jobs__id__route.GET],
  ['DELETE', '/api/analysis/jobs/:id', r_analysis_jobs__id__route.DELETE],
  ['PATCH', '/api/analysis/jobs/:id/visibility', r_analysis_jobs__id__visibility_route.PATCH],
  ['GET', '/api/analysis/jobs', r_analysis_jobs_route.GET],
  ['POST', '/api/analysis/jobs', r_analysis_jobs_route.POST],
  ['GET', '/api/market/instruments/:id/decisions', r_market_instruments__id__decisions_route.GET],
  ['GET', '/api/market/instruments/:id', r_market_instruments__id__route.GET],
  ['PATCH', '/api/market/instruments/:id/sync', r_market_instruments__id__sync_route.PATCH],
  ['GET', '/api/market/instruments', r_market_instruments_route.GET],
  ['POST', '/api/paper/analyze', r_paper_analyze_route.POST],
  ['POST', '/api/paper/decisions/:id/execute', r_paper_decisions__id__execute_route.POST],
  ['POST', '/api/paper/portfolio', r_paper_portfolio_route.POST],
  ['PATCH', '/api/paper/portfolio/settings', r_paper_portfolio_settings_route.PATCH],
  ['GET', '/api/paper', r_paper_route.GET],
  ['POST', '/api/paper/trades', r_paper_trades_route.POST],
  ['POST', '/api/paper/watchlist', r_paper_watchlist_route.POST],
  ['DELETE', '/api/paper/watchlist', r_paper_watchlist_route.DELETE],
  ['GET', '/api/stripe/checkout', r_stripe_checkout_route.GET],
  ['POST', '/api/stripe/checkout', r_stripe_checkout_route.POST],
  ['POST', '/api/stripe/webhook', r_stripe_webhook_route.POST],
];

const app = new Hono();

for (const [method, routePath, handler] of routes) {
  app.on(method as 'GET', routePath, (c) => {
    const context: RequestContext = {
      request: c.req.raw,
      cookies: new Map(),
      headers: new Map()
    };
    return runWithContext(context, async () => {
      const params = c.req.param();
      const response = await handler(c.req.raw, { params: Promise.resolve(params) });
      return attach(response);
    });
  });
}

const port = Number(process.env.BACKEND_PORT || 8009);
serve({ fetch: app.fetch, port, hostname: process.env.BACKEND_HOST || '127.0.0.1' }, (info) => {
  console.log(`StockDepth backend listening on http://${info.address}:${info.port}`);
});
