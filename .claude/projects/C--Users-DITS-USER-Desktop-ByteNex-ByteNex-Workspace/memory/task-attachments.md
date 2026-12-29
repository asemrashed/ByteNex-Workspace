---
name: task-attachments
description: Cloudinary file attachments for tasks under Phase 3
metadata:
  type: project
---

Implemented Cloudinary file attachments for tasks:
- src/lib/storage/types.ts — StorageProvider interface (upload/getUrl/delete)
- src/lib/storage/cloudinary.ts — Cloudinary provider (signed expiring URLs, type authenticated)
- src/lib/storage/factory.ts — provider resolved from STORAGE_PROVIDER env
- src/lib/upload-validation.ts — 10 MB limit, extension + MIME allowlist, magic-bytes check
- src/components/ui/file-uploader.tsx — shared reusable FileUploader
- src/app/actions/task-attachments.ts — server actions: getTaskAttachments, uploadTaskAttachment, deleteTaskAttachment, getAttachmentDownloadUrl (all requireProjectAccess)
- src/app/projects/[id]/task-attachments-section.tsx — client section listing attachments + upload
- Wired into project-tasks-view.tsx task cards (below comments) and project-detail-view.tsx tasks
- .env.example — added STORAGE_PROVIDER

Still to verify: build/typecheck, migration not needed (Attachment model already exists in schema).
Why: Phase 3 deliverable "Cloudinary attachments".
How to apply: run `npx tsc --noEmit` and `npm run build` to verify; add a migration if schema changes.