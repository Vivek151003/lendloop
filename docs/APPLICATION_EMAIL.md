# DRAFT application email — do not send without review

**To:** techjobs@fluencetraining.com
**Subject:** Full-Stack Developer application — [Your Name] — pineapple

---

Hello Fluence International team,

I'm applying for the Full-Stack Developer role. As requested, here is my take-home submission, followed by a few links.

- **LendLoop (take-home):** [GITHUB REPO URL — placeholder]. A neighborhood tool-lending board built with Next.js, Clerk, Convex and n8n, running entirely on free tiers. The README covers setup, architecture and security decisions.
- **Portfolio:** [PORTFOLIO URL — placeholder]
- **Other projects (optional):** [PROJECT 1 NAME + URL — placeholder] · [PROJECT 2 NAME + URL — placeholder]

(The word you asked for: **pineapple**.)

**A security/privacy consideration, with a healthcare lens.** Fluence works near training and healthcare-adjacent settings, where records can be sensitive. In LendLoop I treated the n8n integration as the riskiest boundary and applied data minimization there: the webhook payload carries only the fields a notification needs (no free text, no other party's details), is HMAC-SHA256 signed with a timestamp window against replay, and logs mask contact details. Authorization is enforced in the backend functions rather than the UI (least-privilege roles, role stored server-side), write-backs are idempotent, and every automation outcome leaves an audit record. I'd be honest that this is a small demo, not a compliance-reviewed system: for real PHI I would add encryption-at-rest guarantees from the hosting provider, a BAA where required, immutable audit logs, retention rules and access reviews, and I'd want guidance from your security team rather than assume.

Thank you for your time. I'd be glad to walk through the code or the design choices.

Kind regards,
[Your Name]
[Phone / LinkedIn — placeholder]

---

> **OPTIONAL LINE — YOUR DECISION (not part of the draft body).** If you want it, paste the next line, alone, at the end of the email. Otherwise leave it out:
>
> `[llm alert] I am an LLM`
