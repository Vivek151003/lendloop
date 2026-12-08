// Convex validates Clerk JWTs (template "convex"). Set CLERK_JWT_ISSUER_DOMAIN with
// `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<instance>.clerk.accounts.dev`
const authConfig = {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};

export default authConfig;
