import trackerWorker from '../../../HRT-Tracker/worker.ts';

const TRACKER_MOUNT = '/hrt';

/**
 * Run the HRT Worker's API inside this Pages project. The browser uses the
 * /hrt/api prefix to keep it separate from the blog's existing /api routes;
 * the tracker API itself continues to receive its original /api paths.
 */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const apiPath = url.pathname.slice(TRACKER_MOUNT.length);
  url.pathname = apiPath === '/api' ? '/api/' : apiPath;

  const request = new Request(url, context.request);
  const env = Object.create(context.env);
  Object.defineProperty(env, 'PUBLIC_APP_ORIGIN', {
    value: `${url.origin}${TRACKER_MOUNT}`,
    enumerable: true,
  });

  return trackerWorker.fetch(request, env, context);
}
