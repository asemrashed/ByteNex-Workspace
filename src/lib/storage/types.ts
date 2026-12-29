
export type StorageProvider = {
  /** Upload a file buffer; returns a provider-agnostic storage key */
  upload: (options: {
    buffer: Buffer;
    mimeType: string;
    fileName: string;
  }) => Promise<{ storageKey: string; publicId: string }>;

  /** Get a signed/expiring URL for a stored file; public content can use a stable CDN URL */
  getUrl: (options: {
    storageKey: string;
    expiresInSeconds?: number;
  }) => Promise<string>;

  /** Delete a file by its storage key */
  delete: (options: {
    storageKey: string;
  }) => Promise<void>;
};

