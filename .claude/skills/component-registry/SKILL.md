---
name: component-registry
description: Use BEFORE creating any UI component, to check what already exists. TEMPLATE: index of primitives and app components, fill per project.
---

# Component Registry (TEMPLATE — fill per project)

## 🧱 shadcn Primitives (NEVER recreate — universal across projects)
Button, Input, Textarea, Select, Checkbox, Radio, Switch, Dialog, Sheet, Drawer,
Table, Card, Badge, Tabs, Tooltip, Popover, Dropdown, Calendar, Form, Toast, Skeleton.

## 🧩 Shared App Components (src/components/ui)
| Component | Path | Used For |
|-----------|------|----------|
| DataTable | src/components/ui/data-table | ALL list/table views, pagination, sort, filters |
| StatCard | src/components/ui/stat-card | Dashboard KPI cards |
| PageHeader | src/components/ui/page-header | Title + breadcrumb + actions |
| FilterBar | src/components/ui/filter-bar | Search + filters above tables |
| FormModal | src/components/ui/form-modal | Any create/edit dialog |
| ConfirmDialog | src/components/ui/confirm-dialog | Destructive actions |
| EmptyState | src/components/ui/empty-state | No data UI |
| ErrorState | src/components/ui/error-state | Error UI |
| RoleGate | src/components/ui/role-gate | Role-based conditional render |
| LoadingSkeleton | src/components/ui/loading-skeleton | Page/table skeletons |
| Pagination | src/components/ui/pagination | Cursor + offset |
| FileUploader | src/components/ui/file-uploader | Storage provider-agnostic (see `storage`) |
| UserAvatar | src/components/ui/user-avatar | Any dashboard |

## 🧩 Project-Specific Components — add rows here as they're built
| Component | Path | Used For |
|-----------|------|----------|
| {{ComponentName}} | {{path}} | {{where used}} |

## 📋 Rules
- BEFORE creating ANY component → search this file first.
- 80%+ similar to something listed → EXTEND with props, don't fork.
- Role differences → `RoleGate` or a `role` prop — never a per-role duplicate (see `reusable-components`).
- New reusable component → add it to this table in the same PR that introduces it.
