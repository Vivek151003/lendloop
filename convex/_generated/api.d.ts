/* eslint-disable */
/**
 * Generated `api` utility. (Hand-written equivalent of `npx convex codegen`
 * output; `npx convex dev` will overwrite it. Keep the module list in sync.)
 */
import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as admin from "../admin.js";
import type * as automation from "../automation.js";
import type * as events from "../events.js";
import type * as http from "../http.js";
import type * as loans from "../loans.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  automation: typeof automation;
  events: typeof events;
  http: typeof http;
  loans: typeof loans;
  tools: typeof tools;
  users: typeof users;
}>;

export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;
export declare const components: {};
