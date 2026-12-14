import routes from '../assets/config/url-routes.json' with { type: 'json' };
import { routeRequest } from './redirects.mjs';
import { firebaseHelper } from './firebase-helper.mjs';
export default {
  async fetch(request, env) { return await firebaseHelper(request, env) ?? routeRequest(request, routes); }
};
