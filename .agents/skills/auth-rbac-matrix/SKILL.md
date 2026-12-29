---
name: auth-rbac-matrix
description: Use when defining roles/permissions, implementing authentication, or changing access control for ByteNex Workspace.
---

# ByteNex Workspace — Authentication & RBAC

## Authentication methods
- Google OAuth AND email/password login are both required in MVP.
- Use Auth.js with a currently compatible adapter/configuration; verify version-specific APIs.
- No public registration. Accounts must be invited/approved by an authorized administrator.
- Google OAuth callback must not automatically grant company access. Match/link identities safely using verified provider email and an existing invited account; handle collisions explicitly.
- Hash passwords with a maintained password-hashing algorithm. Never store plaintext passwords.
- Secure, HTTP-only, same-site cookies; use HTTPS in production.
- Password reset tokens are random, hashed at rest, single-use and expire quickly. Send through SMTP.

## Roles
- **Super Admin:** system-wide administration, user/role management and all company data.
- **Co-founder:** company-wide operational visibility and management permissions assigned by policy; no implicit ability to grant roles unless explicitly authorized.
- **Member:** access to company-wide projects by default, assigned/relevant work and shared records; restricted project and private-note access remains permission-controlled.

## Permission matrix baseline
| Permission | Super Admin | Co-founder | Member |
|---|:---:|:---:|:---:|
| company.dashboard.read | ✅ | ✅ | ✅ |
| users.read | ✅ | ✅ | Limited/self |
| users.invite | ✅ | ✅ Member role only | ❌ |
| users.manage_roles | ✅ | ❌ | ❌ |
| projects.read_company | ✅ | ✅ | ✅ |
| projects.create | ✅ | ✅ | ❌ |
| projects.update | ✅ | ✅ | Project owner only |
| projects.manage_members | ✅ | ✅ | ❌ |
| tasks.create | ✅ | ✅ | ✅ |
| tasks.assign | ✅ | ✅ | ✅ within eligible project scope |
| tasks.update | ✅ | ✅ | Assigned/creator/authorized project member |
| tickets.create | ✅ | ✅ | ✅ |
| tickets.assign | ✅ | ✅ | ✅ within eligible scope |
| notes.create | ✅ | ✅ | ✅ |
| notes.read_shared | ✅ | ✅ | Recipient/creator only |
| reports.company.read | ✅ | ✅ | Limited dashboard data |

This is the MVP policy; record any change here. All checks must be enforced server-side in every query/action, not just hidden in UI.

## Rules
- Only Super Admin can grant/revoke roles by default. Any change to this rule requires explicit product-owner approval.
- Never trust role, user ID, project membership or ownership supplied by the client.
- Scope database reads and writes by authenticated identity and permission before returning data.
- Avoid leaking whether private records exist; use consistent 404/403 policy as appropriate.
- Test unauthenticated, wrong-role, non-member and cross-user access for every protected resource.
